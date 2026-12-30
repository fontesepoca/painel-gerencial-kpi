import { bonificacaoDaLinha, folhaDoPrePedido, preco6, qtd, valor2, type LinhaDaFolha, type Totais } from "@/lib/impressaoDoPrePedido";
import type { ImpressaoDoPrePedido } from "@/types/pre-pedido";
import type { TermoImpresso } from "@/types/termo";

/**
 * A folha do pré-pedido no desenho da 9815 (spec 2026-12-17-simulador-imprimir-pre-pedido; modelo: a foto
 * do 44272). Na tela, as cores do tema; no papel, preto no branco com o cinza e o vermelho da 9815 (o CSS
 * `.folha-pp` do globals.css). As contas vêm de `folhaDoPrePedido`, conferida pela sp73.
 *
 * No lugar do BONIFIC da 9815, os grupos BONIFICAÇÃO e VERBA, do termo gravado (DIVERGENCIAS.md, 29). Sem termo, "—".
 */
export function FolhaDoPrePedido({ dados, termos }: { dados: ImpressaoDoPrePedido; termos: readonly TermoImpresso[] }) {
  const folha = folhaDoPrePedido(dados, termos);

  return (
    <article className="folha-pp" aria-label={`Pré-pedido ${dados.codPrePedido}`}>
      <div className="folha-pp-titulo">Pré-Pedido</div>

      <header className="folha-pp-cabecalho">
        <div className="folha-pp-nro">
          Nro: <b>{dados.codPrePedido}</b>
        </div>
        <dl className="folha-pp-partes">
          <dt>Fornecedor:</dt>
          <dd>{dados.fornecedorDoCabecalho}</dd>
          <dt>Comprador:</dt>
          <dd>{dados.comprador}</dd>
        </dl>
        <div className="folha-pp-prazo">
          <span>Prazo</span>
          <span>{dados.prazo}</span>
        </div>
        <div className="folha-pp-total">
          <span>TOTAL</span>
          <b>R$ {valor2(folha.total)}</b>
        </div>
      </header>

      {folha.cancelado && <div className="folha-pp-cancelado">CANCELADO</div>}

      {folha.fornecedores.map((f) => (
        <section key={f.codFornec ?? "sem"} className="folha-pp-fornecedor">
          <div className="folha-pp-barra">
            <span className="folha-pp-rotulo">Fornec:</span> <span className="folha-pp-nome">{f.codFornec ?? ""} - {f.fornecedor}</span>
          </div>

          {f.filiais.map((b) => (
            <div key={b.codFilial} className="folha-pp-filial">
              <div className="folha-pp-barra">
                <span>
                  <span className="folha-pp-rotulo">FIL:</span>{" "}
                  <span className="folha-pp-nome">
                    {b.codFilial} - {b.razao}
                  </span>
                </span>
                <span>
                  <span className="folha-pp-rotulo">CNPJ:</span> <span className="folha-pp-nome">{b.cnpj}</span>
                </span>
                {b.prazo !== null && (
                  <span>
                    <span className="folha-pp-rotulo">Prazo:</span> <span className="folha-pp-nome">{b.prazo}</span>
                  </span>
                )}
              </div>

              <table className="folha-pp-tabela">
                <LarguraDasColunas />
                <thead>
                  <tr className="folha-pp-grupos">
                    <th colSpan={3} />
                    <th colSpan={4}>COMPRA</th>
                    <th colSpan={2} />
                    <th colSpan={3}>BONIFICAÇÃO</th>
                    <th colSpan={2}>VERBA</th>
                    <th colSpan={2}>FINAL</th>
                  </tr>
                  <tr>
                    <th>Item</th>
                    <th>Cód</th>
                    <th className="folha-pp-texto">Produto</th>
                    <th>QDE</th>
                    <th>Pr.NET</th>
                    <th>Pr.Unit</th>
                    <th>Vl.Total</th>
                    <th>Peso(kg)</th>
                    <th>Volume</th>
                    <th>Un.</th>
                    <th>R$</th>
                    <th>%</th>
                    <th>R$</th>
                    <th>% e R$/un</th>
                    <th>Preço</th>
                    <th>SubTotal</th>
                  </tr>
                </thead>
                <tbody>
                  {b.itens.map((i) => (
                    <tr key={`${i.nroItem}-${i.codProd}`}>
                      <td>{i.nroItem}</td>
                      <td>{i.codProd}</td>
                      <td className="folha-pp-texto">{i.descricao ?? ""}</td>
                      <td>{qtd(i.qtPedida)}</td>
                      <td>{preco6(i.prNet)}</td>
                      <td>{preco6(i.prCompra)}</td>
                      <td>{valor2(i.vlTotal)}</td>
                      <td>{valor2(i.pesoBruto)}</td>
                      <td>{valor2(i.volume)}</td>
                      <CelulasDaNegociacao de={i} />
                      <td>{preco6(i.prFinal)}</td>
                      <td>{valor2(i.subTotal)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <LinhaDeTotais rotulo={`TOTAL DA FIL: ${b.codFilial}`} totais={b.totais} />
                </tfoot>
              </table>
            </div>
          ))}
        </section>
      ))}

      <table className="folha-pp-tabela folha-pp-final">
        <LarguraDasColunas />
        <tfoot>
          <LinhaDeTotais rotulo="TOTAL FINAL" totais={folha.totalFinal} />
        </tfoot>
      </table>

      {dados.obs.length > 0 && (
        <section className="folha-pp-obs">
          <h2>**Observações:</h2>
          {dados.obs.map((o, n) => (
            <p key={n}>{o}</p>
          ))}
        </section>
      )}

      {dados.contatos.length > 0 && (
        <section className="folha-pp-agendamento">
          <h2>Gentileza solicitar agendamento no departamento de RM</h2>
          <table>
            <thead>
              <tr>
                <th>Fil</th>
                <th>Contato</th>
                <th>Email Agendamento</th>
                <th>Email XML</th>
              </tr>
            </thead>
            <tbody>
              {dados.contatos.map((c) => (
                <tr key={c.codFilial}>
                  <td>{c.fantasia ?? c.codFilial}</td>
                  <td>{c.contato ?? ""}</td>
                  <td>{c.emailAgendamento ?? ""}</td>
                  <td>{c.emailXml ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </article>
  );
}

/**
 * As larguras das 16 colunas, em %: as tabelas das filiais e a do TOTAL FINAL ficam alinhadas entre si. Cada uma cabe o
 * maior conteúdo medido (total de 1.256.517,48; preço de 138,991234), no papel e na leitura ampliada.
 */
const LARGURAS = [3.2, 4.5, 17.4, 4.5, 6.1, 6.1, 6.8, 5.6, 4.7, 4.6, 6.1, 4.6, 6.1, 6.8, 6.1, 6.8];

function LarguraDasColunas() {
  return (
    <colgroup>
      {LARGURAS.map((l, n) => (
        <col key={n} style={{ width: `${l}%` }} />
      ))}
    </colgroup>
  );
}

/** Bonificação (un., R$ e %) e verba (R$ e o que foi digitado), de um item ou de um total. */
function CelulasDaNegociacao({ de }: { de: LinhaDaFolha | Totais }) {
  const n = bonificacaoDaLinha(de);
  return (
    <>
      <td>{n.un}</td>
      <td>{n.valor}</td>
      <td>{n.pct}</td>
      <td>{n.verbaValor}</td>
      <td className="folha-pp-verba">{n.verbaDigitada}</td>
    </>
  );
}

/** A linha de totais: as 6 primeiras colunas viram o rótulo; a verba digitada e o Preço ficam vazios. */
function LinhaDeTotais({ rotulo, totais }: { rotulo: string; totais: Totais }) {
  return (
    <tr>
      <td colSpan={6} className="folha-pp-rotulo-total">
        {rotulo}
      </td>
      <td>{valor2(totais.vlTotal)}</td>
      <td>{valor2(totais.peso)}</td>
      <td>{valor2(totais.volume)}</td>
      <CelulasDaNegociacao de={totais} />
      <td />
      <td>{valor2(totais.subTotal)}</td>
    </tr>
  );
}
