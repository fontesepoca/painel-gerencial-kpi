import {
  OPCOES_DIVERGENCIA,
  TEXTO_CANCELAMENTO,
  TEXTO_CREDITO,
  TEXTO_DIVERGENCIA,
  TEXTO_FISCAL_INTRO,
  TEXTO_GARANTIA,
  TEXTO_OBJETO,
  textoForo,
  textoSt,
  type TermoMontado,
} from "@/lib/termoDeNegociacao";

/**
 * Um Termo de Negociação na folha (spec 2026-12-03-pre-compra-carrinho-e-termo, seção 7), fiel ao
 * modelo do docx: cabeçalho, as 7 cláusulas e as assinaturas. Só desenha: os textos e os números
 * vêm prontos de `montarTermos`. Na tela segue o tema; no papel, sempre preto no branco
 * (`.termo-folha` em globals.css). Cada termo começa numa folha nova. `faixa`: a situação do pré-pedido que tira o
 * valor do termo (`faixaDoTermo`); só no termo gravado.
 */
export function TermoDeNegociacao({ termo: t, faixa = null }: { termo: TermoMontado; faixa?: string | null }) {
  return (
    <article className="termo-folha" aria-label={`Termo de negociação nº ${t.numero}`}>
      <header className="termo-cabecalho">
        <h1>TERMO DE NEGOCIAÇÃO COMERCIAL E ACORDO DE FORNECIMENTO Nº {t.numero}</h1>
        <p>
          <span>
            <b>Data de Emissão:</b> {t.dataEmissao}
          </span>
          <span>
            <b>Filial / Região:</b> {t.filialRegiao}
          </span>
          <span>
            <b>Cenário Tributário:</b> {t.cenario} · {t.icmsSobreCbs}
          </span>
        </p>
        <p>
          <b>Validade das Condições:</b> {t.validade}
        </p>
        {faixa !== null && <div className="termo-faixa">{faixa}</div>}
      </header>

      <section>
        <h2>1. QUALIFICAÇÃO DAS PARTES</h2>
        <p>
          <b>COMPRADOR:</b> {t.comprador.razaoSocial}, inscrita no CNPJ sob o nº {t.comprador.cnpj}, Inscrição Estadual nº{" "}
          {t.comprador.ie}, com sede em {t.comprador.endereco}, neste ato representada por seu comprador responsável,{" "}
          {t.comprador.nome}.
        </p>
        <p>
          <b>FORNECEDOR:</b> {t.fornecedor.razaoSocial}, inscrita no CNPJ sob o nº {t.fornecedor.cnpj}, Inscrição Estadual nº{" "}
          {t.fornecedor.ie}, enquadrada no Regime Tributário: {t.fornecedor.regime}, com sede em {t.fornecedor.endereco}, neste
          ato representada por {t.fornecedor.representante}.
        </p>
      </section>

      <section>
        <h2>2. OBJETO E PREMISSAS DA NEGOCIAÇÃO</h2>
        <p>{TEXTO_OBJETO}</p>
      </section>

      <section>
        <h2>3. ITENS NEGOCIADOS, VOLUMES, BONIFICAÇÕES E VERBAS</h2>
        <table className="termo-tabela">
          <thead>
            <tr>
              <th>Cód.</th>
              <th className="termo-texto">Descrição do Produto</th>
              <th>Qtd. Comprada</th>
              <th>Qtd. Bonif.</th>
              <th>Bonif. Gera Crédito?</th>
              <th>Custo Unit. Bruto (R$)</th>
              <th>Frete FOB (%)</th>
              <th>Verba (% / R$)</th>
              <th>Base Verba</th>
              <th>Total Bruto (R$)</th>
            </tr>
          </thead>
          <tbody>
            {t.itens.map((i, n) => (
              <tr key={`${i.cod}-${n}`}>
                <td>{i.cod}</td>
                <td className="termo-texto">{i.descricao}</td>
                <td className="termo-num">{i.qtd}</td>
                <td className="termo-num">{i.bonif}</td>
                <td>{i.geraCredito}</td>
                <td className="termo-num">{i.custo}</td>
                <td className="termo-num">{i.freteFob}</td>
                <td className="termo-num termo-verba">{i.verba}</td>
                <td>{i.baseVerba}</td>
                <td className="termo-num">{i.totalBruto}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>TOTAL</td>
              <td className="termo-texto">{t.linhaTotal.skus}</td>
              <td className="termo-num">{t.linhaTotal.qtd}</td>
              <td className="termo-num">{t.linhaTotal.bonif}</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td className="termo-num">{t.linhaTotal.verba}</td>
              <td>—</td>
              <td className="termo-num">{t.linhaTotal.totalBruto}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      <section>
        <h2>4. DETALHAMENTO FISCAL E TRIBUTOS NEGOCIADOS (ENTRADA E REFORMA)</h2>
        <p>{TEXTO_FISCAL_INTRO}</p>
        <table className="termo-tabela termo-fiscal">
          <thead>
            <tr>
              <th>Cód.</th>
              <th>NCM</th>
              <th>CST / cClassTrib</th>
              <th>Regra Reforma (CBS/IBS)</th>
              <th>IPI (%)</th>
              <th>ICMS Ent. (%)</th>
              <th>Red. Base ICMS (%)</th>
              <th>ST saída (R$/un)</th>
              <th>ST entrada (R$/un)</th>
              <th>PIS / COFINS (%)</th>
              <th>CBS Efetiva (%)</th>
              <th>IBS Est. + Mun. (%)</th>
              <th>Custo Líq. NET (R$/un)</th>
            </tr>
          </thead>
          <tbody>
            {t.fiscal.map((f, n) => (
              <tr key={`${f.cod}-${n}`}>
                <td>{f.cod}</td>
                <td>{f.ncm}</td>
                <td>{f.cstClass}</td>
                <td>{f.regra}</td>
                <td className="termo-num">{f.ipi}</td>
                <td className="termo-num">{f.icms}</td>
                <td className="termo-num">{f.redBase}</td>
                <td className="termo-num">{f.st}</td>
                <td className="termo-num">{f.stEntrada}</td>
                <td className="termo-num">{f.pisCofins}</td>
                <td className="termo-num">{f.cbs}</td>
                <td className="termo-num">{f.ibs}</td>
                <td className="termo-num">{f.custoNet}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          <b>Aproveitamento de Crédito:</b> {TEXTO_CREDITO}
        </p>
        <p>
          <b>Substituição Tributária (ST):</b> {textoSt(t.ufDestino)}
        </p>
      </section>

      <section>
        <h2>5. RESUMO FINANCEIRO E CONDIÇÕES COMERCIAIS</h2>
        <table className="termo-tabela termo-resumo">
          <thead>
            <tr>
              <th className="termo-texto">Indicador da Negociação</th>
              <th className="termo-texto">Valor / Condição</th>
            </tr>
          </thead>
          <tbody>
            {t.resumo.map((r) => (
              <tr key={r.indicador}>
                <td className="termo-texto">{r.indicador}</td>
                <td className="termo-texto">{r.valor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>6. CLÁUSULA DE CONFORMIDADE FISCAL E DIVERGÊNCIAS</h2>
        <p>
          <b>Divergência de Preço ou Impostos:</b> {TEXTO_DIVERGENCIA}
        </p>
        <ul>
          {OPCOES_DIVERGENCIA.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
        <p>
          <b>Garantia de Crédito (Reforma Tributária):</b> {TEXTO_GARANTIA}
        </p>
        <p>
          <b>Cancelamento e Atrasos:</b> {TEXTO_CANCELAMENTO}
        </p>
      </section>

      <section className="termo-final">
        <h2>7. FORO E DISPOSIÇÕES FINAIS</h2>
        <p>{textoForo(t.foro)}</p>
        <p className="termo-local">{t.localData}</p>

        <div className="termo-assinaturas">
          <Assinatura titulo="PELO COMPRADOR" nome={t.comprador.nome} cargo="Cargo: Comprador" />
          <Assinatura titulo="PELO FORNECEDOR" nome={t.fornecedor.representante} cargo="Cargo: Executivo de Contas / Diretor" />
          <Assinatura titulo="TESTEMUNHA 1" nome="Nome:" />
          <Assinatura titulo="TESTEMUNHA 2" nome="Nome:" />
        </div>
      </section>
    </article>
  );
}

function Assinatura({ titulo, nome, cargo }: { titulo: string; nome: string; cargo?: string }) {
  return (
    <div className="termo-assinatura">
      <p>
        <b>{titulo}</b>
      </p>
      <p className="termo-linha" aria-hidden />
      <p>{nome}</p>
      <p>CPF: {cargo ? "[000.000.000-00]" : ""}</p>
      {cargo && <p>{cargo}</p>}
    </div>
  );
}
