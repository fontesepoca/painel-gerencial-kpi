namespace Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

/// <summary>
/// Consultas do **detalhamento** do DRE — o que a 9815 abre com duplo clique no valor.
/// **Somente leitura.**
///
/// <para>São três telas, não uma por linha clicável:</para>
/// <list type="number">
///   <item><b>Receita por cliente</b> — `(+) RECEITA BRUTA` e `(=) RECEITAS LIQUIDAS`
///         abrem a mesma, com a mesma query;</item>
///   <item><b>Devolução por motivo</b> — só `(-) DEVOLUCAO`;</item>
///   <item><b>Lançamentos</b> — toda linha de grupo, nos três blocos do DRE.</item>
/// </list>
///
/// <para><b>As duas primeiras saem de propósito do que a 9815 faz.</b> As telas dela não
/// somam o valor da linha clicada, e nem concordam entre si. Decisão do Gabriel em
/// 01/09/2026, medida e revertível — ver `docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md` §4.</para>
/// </summary>
/// <remarks>
/// <b>Alias de coluna aqui não leva sublinhado.</b> O Dapper casa coluna com propriedade
/// ignorando maiúsculas, mas <b>não</b> ignora o sublinhado: <c>QDE_NF</c> não encontra
/// <c>QdeNf</c>, e o campo fica no valor padrão — zero, sem erro nenhum. Foi assim que a
/// coluna Notas do detalhamento saiu zerada em 02/09/2026, com todo o resto correto.
/// O restante do projeto já seguia a convenção (<c>sum(QdeReg) AS QDEREG</c>).
/// </remarks>
public static class DreDetalheQueries
{
    /// <summary>
    /// Receita por cliente — a tela de `(+) RECEITA BRUTA` e `(=) RECEITAS LIQUIDAS`.
    ///
    /// <para><b>Corrigida em relação à 9815</b>, para fechar com a linha clicada. A original
    /// subtrai ST de `ptabela` <b>e</b> de `punit`; como o desconto é a diferença entre os
    /// dois, o ST se cancela ali — e é por isso que o `ABAT./DESC.` era a única das quatro
    /// linhas que já fechava ao centavo. As fórmulas aqui são as da apuração.</para>
    ///
    /// <para>A devolução também passou a usar o recorte da apuração: junção com `PCPEDC`
    /// exigindo `CONDVENDA IN (1,3,5,6,8)` e junção interna com `PCPRODUT`, sem o
    /// `mostra_dre` que a 9815 aplica só aqui. Medido em `dc2`: as cinco colunas passaram a
    /// bater com o DRE, e a lista perdeu um cliente que existia só por uma devolução fora
    /// do critério.</para>
    ///
    /// <para><b>Um bloco só por eixo, não um por filial.</b> A 9815 monta um par de
    /// `UNION ALL` para cada filial selecionada; com três filiais são seis blocos. É
    /// geração de código do Delphi, não critério — o conjunto de linhas é idêntico ao de
    /// um `IN`, e o `IN` não cresce com a seleção.</para>
    ///
    /// <para><b>{2} e {3} são o filtro por fornecedor</b>, um em cada bloco: o mesmo
    /// `PR.CODFORNEC` que a apuração usa, sobre a mesma tabela `PCPRODUT` que já estava na
    /// consulta. Sem filtro os dois são vazios e o texto é o de sempre.</para>
    ///
    /// <para><b>Aqui o detalhe FECHA com a célula</b>, ao contrário da tela de despesas:
    /// a receita filtrada sai do produto, item a item, e não há rateio nenhum pelo caminho.
    /// A 9815 não filtra esta tela — ver `docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md`.</para>
    ///
    /// <para>Binds: {0} filiais das vendas, {2} fornecedores, :dtIni1/:dtFim1; {1} filiais
    /// das devoluções, {3} fornecedores, :dtIni2/:dtFim2. <b>Ordem posicional</b> — ODP.NET
    /// com `BindByName=false`.</para>
    /// </summary>
    public const string ReceitaPorCliente = """
        SELECT CODCLI, CLIENTE, CIDADE, QDENF,
               VLTABELA                    AS RECEITABRUTA,
               VLTABELA - VLVENDA          AS DESCONTO,
               VLDEVOLUCAO                 AS DEVOLUCAO,
               VLVENDA - VLDEVOLUCAO       AS RECEITALIQUIDA,
               VLCUSTOFIN - VLCMVDEVOL     AS CUSTOLIQ
          FROM (
                SELECT CODCLI, CLIENTE, CIDADE,
                       COUNT(DISTINCT NUMNOTA)   AS QDENF,
                       SUM(NVL(VLTABELA,0))      AS VLTABELA,
                       SUM(NVL(VLVENDA,0))       AS VLVENDA,
                       SUM(NVL(VLDEVOLUCAO,0))   AS VLDEVOLUCAO,
                       SUM(NVL(VLCUSTOFIN,0))    AS VLCUSTOFIN,
                       SUM(NVL(VLCMVDEVOL,0))    AS VLCMVDEVOL
                  FROM (
                        SELECT cli.codcli AS CODCLI, cli.cliente AS CLIENTE,
                               cli.municcob AS CIDADE, NF.numnota AS NUMNOTA,
                               (decode(MV.custofin, 0,
                                       MV.custofinest - nvl(MV.st,0) - nvl(MVC.vlfecp,0),
                                       MV.custofin    - nvl(MV.st,0) - nvl(MVC.vlfecp,0)) * MV.qt) AS VLCUSTOFIN,
                               (MV.punit   * MV.qt) AS VLVENDA,
                               (MV.ptabela * MV.qt) AS VLTABELA,
                               0 AS VLDEVOLUCAO,
                               0 AS VLCMVDEVOL
                          FROM PCNFSAID NF, PCMOV MV, PCMOVCOMPLE MVC, PCPRODUT PR, pcclient cli,
                               (SELECT clie.codcli, ce.codfil, ce.mostra_dre
                                  FROM cliente_especial ce, pcclient clie
                                 WHERE clie.codcliprinc = ce.codcli) esp
                         WHERE NF.numtransvenda = MV.numtransvenda
                           AND mv.numtransitem  = mvc.numtransitem (+)
                           AND MV.CODPROD       = PR.CODPROD
                           AND NF.codcli        = esp.codcli (+)
                           AND NF.CODFILIAL     = esp.codfil (+)
                           AND NF.codcli        = cli.codcli
                           AND MV.DTCANCEL      IS NULL
                           AND NF.DTCANCEL      IS NULL
                           AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,
                                                6108,6922,6102,6114,6115,6117,6119,6404,6910)
                           AND ( (NVL(NF.VLTABELA,0) > 0) OR (NVL(NF.VLTOTGER,0) > 0)
                              OR (NVL(NF.VLTOTAL,0) > 0)  OR (NVL(NF.VLCUSTOFIN,0) > 0) )
                           AND ( (NF.CONDVENDA IN (1,3,5,6,8)) OR (NF.ESPECIE = 'CO') )
                           AND NF.DTSAIDA BETWEEN :dtIni1 AND :dtFim1
                           AND NF.CODFILIAL IN ({0})
                           {2}
                           AND ( (nvl(esp.mostra_dre,'S') = 'S') OR (NF.CONDVENDA IN (5)) )
                           AND nvl(PR.codsec,0) <> @@SECAO_SEM_CUSTO@@
                        UNION ALL
                        SELECT cli.codcli, cli.cliente, cli.municcob, NFE.numnota,
                               0, 0, 0,
                               round( NVL(nvl(MV.QT, mv.QTCONT),0)
                                    * NVL(nvl(MV.punit, mv.punitcont),0), 2),
                               ( NVL(MV.QT,0)
                               * ( NVL(decode(MV.custofin,0,MV.custofinest,MV.custofin),0)
                                   - nvl(MV.st,0) - nvl(MVC.vlfecp,0) ) )
                          FROM PCNFENT NFE, PCMOV MV, PCMOVCOMPLE MVC, PCPEDC PED,
                               PCPRODUT PR, PCCLIENT CLI
                         WHERE NFE.numnota     = MV.numnota      (+)
                           AND NFE.numtransent = MV.numtransent  (+)
                           AND mv.numtransitem = mvc.numtransitem (+)
                           AND MV.numped       = PED.numped      (+)
                           AND MV.CODPROD      = PR.CODPROD
                           AND NFE.codfornec   = cli.codcli
                           AND nvl(PED.CONDVENDA,1) IN ('1','3','5','6','8')
                           AND NFE.DTENT BETWEEN :dtIni2 AND :dtFim2
                           AND NFE.CODFILIAL IN ({1})
                           {3}
                           AND NFE.TIPODESCARGA IN ('6','7')
                           AND MV.DTCANCEL IS NULL
                           AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA')
                           AND MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)
                           AND MV.CODSEC <> @@SECAO_SEM_CUSTO@@
                       )
                 GROUP BY CODCLI, CLIENTE, CIDADE
               )
         ORDER BY VLVENDA - VLDEVOLUCAO DESC
        """;

    /// <summary>
    /// Devolução por motivo — a tela de `(-) DEVOLUCAO`.
    ///
    /// <para><b>Corrigida</b> pelos mesmos motivos: recorte da apuração e arredondamento em
    /// duas casas. A 9815 arredonda o item em <b>quatro</b> casas aqui e em duas na tela de
    /// receita, e por isso as duas telas dela devolvem totais diferentes para a mesma
    /// devolução — 1.370.523,2318 contra 1.370.523,10.</para>
    ///
    /// <para>A junção com `PCTABDEV` é externa, como no original: devolução sem motivo
    /// cadastrado continua na conta, com o motivo vazio, em vez de sumir do total.</para>
    ///
    /// <para>O percentual de participação é calculado sobre o total da própria consulta.
    /// Ele fecha em 100 com folga de centésimos — são ~27 motivos arredondados a duas
    /// casas, e a exportação da 9815 fecha em 100,02 pelo mesmo motivo.</para>
    ///
    /// <para><b>{1} é o filtro por fornecedor</b>, pelo `PR.CODFORNEC` da `PCPRODUT` que a
    /// consulta já junta. Como na tela de receita, o detalhe fecha com a célula.</para>
    ///
    /// <para>Binds: :dtIni, :dtFim, {0} filiais, {1} fornecedores.</para>
    /// </summary>
    public const string DevolucaoPorMotivo = """
        SELECT CODMOTIVO, MOTIVO, CULPARCA, QDENF, VLDEVOLUCAO,
               round((VLDEVOLUCAO / SUM(VLDEVOLUCAO) OVER (PARTITION BY NULL)) * 100, 2) AS PPART
          FROM (
                SELECT MOTIVO.CODDEVOL            AS CODMOTIVO,
                       motivo.motivo              AS MOTIVO,
                       motivo.crldevculparca      AS CULPARCA,
                       COUNT(DISTINCT NFE.numnota) AS QDENF,
                       SUM( round( NVL(nvl(MV.QT, mv.QTCONT),0)
                                 * NVL(nvl(MV.punit, mv.punitcont),0), 2) ) AS VLDEVOLUCAO
                  FROM PCNFENT NFE, PCMOV MV, PCMOVCOMPLE MVC, PCPEDC PED,
                       PCPRODUT PR, PCTABDEV MOTIVO
                 WHERE NFE.numnota     = MV.numnota      (+)
                   AND NFE.numtransent = MV.numtransent  (+)
                   AND mv.numtransitem = mvc.numtransitem (+)
                   AND MV.numped       = PED.numped      (+)
                   AND MV.CODPROD      = PR.CODPROD
                   AND NFE.CODDEVOL    = MOTIVO.CODDEVOL (+)
                   AND nvl(PED.CONDVENDA,1) IN ('1','3','5','6','8')
                   AND NFE.DTENT BETWEEN :dtIni AND :dtFim
                   AND NFE.CODFILIAL IN ({0})
                   {1}
                   AND NFE.TIPODESCARGA IN ('6','7')
                   AND MV.DTCANCEL IS NULL
                   AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA')
                   AND MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)
                   AND MV.CODSEC <> @@SECAO_SEM_CUSTO@@
                 GROUP BY MOTIVO.CODDEVOL, motivo.motivo, motivo.crldevculparca
               )
         ORDER BY VLDEVOLUCAO DESC
        """;

    /// <summary>
    /// **Notas do motivo** — o segundo nível do detalhamento de `(-) DEVOLUCAO`.
    ///
    /// <para>A tela de motivos mostra uma coluna NOTAS com a quantidade de notas fiscais.
    /// Esta consulta responde <b>quais</b> são: uma linha por nota, com o valor devolvido
    /// naquele motivo.</para>
    ///
    /// <para><b>É a <see cref="DevolucaoPorMotivo"/> com os mesmos joins e os mesmos oito
    /// filtros</b>, trocando o `GROUP BY` do motivo pelo da nota. Copiar os filtros ao pé da
    /// letra não é preguiça: é o que faz o total desta tela fechar com o valor do motivo.
    /// Qualquer critério a mais ou a menos aqui e a soma passa a ser de outro conjunto de
    /// notas — a mesma lição de <see cref="ImpostoPorProduto"/> e da divergência §4.</para>
    ///
    /// <para><b>O agrupamento leva `NUMTRANSENT`, e não só o número da nota.</b> O número
    /// sozinho se repete entre séries e entre filiais; a transação de entrada é a chave real.
    /// Como a tela de motivos conta `COUNT(DISTINCT NFE.numnota)`, as duas contagens só
    /// batem se as três formas de contar coincidirem no período — e é isso que a consulta 2
    /// da `dc72` mede, motivo a motivo.</para>
    ///
    /// <para><b>Quem devolveu vem do PEDIDO, e não da nota.</b> A `PCNFENT` não tem
    /// `CODCLI` — medido em 28/09/2026, o Oracle recusa com `ORA-00904` —, e o
    /// `CODFORNEC` dela veio vazio em 9 de 10 notas: numa devolução de cliente aquele
    /// campo não é o parceiro. O caminho é o `PCPEDC`, que a consulta já junta pelo
    /// `numped` e que carrega o cliente do pedido original.</para>
    ///
    /// <para><b>O `MAX` existe para não quebrar a contagem.</b> Pôr `PED.CODCLI` no
    /// `GROUP BY` partiria em duas linhas a nota cujos itens viessem de pedidos de
    /// clientes diferentes, e a quantidade de linhas deixaria de bater com o
    /// `COUNT(DISTINCT NFE.numnota)` que a tela de motivos mostra — que é justamente a
    /// invariante desta tela. Como agregado, a nota continua sendo uma linha.</para>
    ///
    /// <para><b>Sem pedido, cai para o parceiro da própria nota</b> (`PCFORNEC`). Todas as
    /// junções aqui são externas, então nota sem um nem outro aparece na lista com o
    /// parceiro vazio, em vez de sumir — e sumir seria pior: a contagem deixaria de bater
    /// com a coluna NOTAS.</para>
    ///
    /// <para><b>Medido em 28/09/2026</b>, setembro na filial 7: das 912 notas, 71 (7,8%,
    /// R$ 26.853,93) ficam sem nome porque não têm pedido nem fornecedor cadastrado. O
    /// fallback recupera 10 delas; o resto é limitação do dado, não da consulta.</para>
    ///
    /// <para><b>O motivo nulo é caso legítimo.</b> A junção com `PCTABDEV` é externa, e
    /// devolução sem motivo cadastrado entra no total da tela com o motivo vazio. Por isso o
    /// filtro usa `NVL(..., -1)` dos dois lados em vez de igualdade simples: `= NULL` não
    /// casa com nada, e a linha "sem motivo" abriria vazia.</para>
    ///
    /// <para>Binds, nesta ordem: :dtIni, :dtFim, {0} filiais, :codMotivo.</para>
    /// </summary>
    public const string NotasDaDevolucao = """
        SELECT NUMNOTA, SERIE, DTENT, NUMTRANSENT, CODPARCEIRO, PARCEIRO, ITENS, VLDEVOLUCAO,
               round((VLDEVOLUCAO / SUM(VLDEVOLUCAO) OVER (PARTITION BY NULL)) * 100, 2) AS PPART
          FROM (
                SELECT NFE.NUMNOTA                AS NUMNOTA,
                       NFE.SERIE                  AS SERIE,
                       NFE.DTENT                  AS DTENT,
                       NFE.NUMTRANSENT            AS NUMTRANSENT,
                       MAX(NVL(PED.CODCLI, NFE.CODFORNEC))  AS CODPARCEIRO,
                       MAX(NVL(CLI.CLIENTE, FORN.FORNECEDOR)) AS PARCEIRO,
                       COUNT(*)                   AS ITENS,
                       SUM( round( NVL(nvl(MV.QT, mv.QTCONT),0)
                                 * NVL(nvl(MV.punit, mv.punitcont),0), 2) ) AS VLDEVOLUCAO
                  FROM PCNFENT NFE, PCMOV MV, PCMOVCOMPLE MVC, PCPEDC PED,
                       PCPRODUT PR, PCTABDEV MOTIVO, PCCLIENT CLI, PCFORNEC FORN
                 WHERE NFE.numnota     = MV.numnota      (+)
                   AND NFE.numtransent = MV.numtransent  (+)
                   AND mv.numtransitem = mvc.numtransitem (+)
                   AND MV.numped       = PED.numped      (+)
                   AND MV.CODPROD      = PR.CODPROD
                   AND NFE.CODDEVOL    = MOTIVO.CODDEVOL (+)
                   AND PED.CODCLI      = CLI.CODCLI      (+)
                   AND NFE.CODFORNEC   = FORN.CODFORNEC   (+)
                   AND nvl(PED.CONDVENDA,1) IN ('1','3','5','6','8')
                   AND NFE.DTENT BETWEEN :dtIni AND :dtFim
                   AND NFE.CODFILIAL IN ({0})
                   AND NFE.TIPODESCARGA IN ('6','7')
                   AND MV.DTCANCEL IS NULL
                   AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA')
                   AND MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)
                   AND MV.CODSEC <> @@SECAO_SEM_CUSTO@@
                   AND NVL(MOTIVO.CODDEVOL, -1) = NVL(:codMotivo, -1)
                 GROUP BY NFE.NUMNOTA, NFE.SERIE, NFE.DTENT, NFE.NUMTRANSENT
               )
         ORDER BY VLDEVOLUCAO DESC
        """;

    /// <summary>
    /// Lançamentos — a tela de toda linha de grupo. **Fiel à 9815**: esta já somava o valor
    /// da linha clicada (`DIRETORIA` fecha em −256.840,02 e `COMPRAS - RAT` em −278.024,83),
    /// e nada aqui foi corrigido.
    ///
    /// <para>É a mesma consulta das despesas da apuração, <b>sem agregação</b>: em vez de
    /// somar por grupo e mês, devolve lançamento a lançamento.</para>
    ///
    /// <para><b>Uma query, três blocos.</b> As duas subconsultas contra `EPCPARDRE` alternam
    /// entre `in` e `not in`, e a combinação é exatamente a divisão que o `MontadorDre` já
    /// faz por `AntesRO`/`AntesLL`:</para>
    ///
    /// <list type="table">
    ///   <item><term>operacional</term><description>`in` LUCRO LIQUIDO, `in` RESULTADO
    ///         OPERACIONAL — as despesas entre LUCRO BRUTO e o SUB-TOTAL</description></item>
    ///   <item><term>pós-operacional</term><description>`in` LUCRO LIQUIDO, `not in`
    ///         RESULTADO OPERACIONAL — RECEITAS FINANCEIRAS, COMPENSAÇÃO DE IMPOSTOS,
    ///         RATEIO DESP. CORPORATIVAS, INDENIZACAO DE MERC. VENC.</description></item>
    ///   <item><term>órfã</term><description>`not in` nas duas — o bloco depois do
    ///         LUCRO LIQUIDO</description></item>
    /// </list>
    ///
    /// <para>E um quarto, <c>antes-do-lucro</c>, que é nosso (30/12/2026): os dois primeiros
    /// juntos, para a linha que reúne lançamentos dos dois lados do RESULTADO OPERACIONAL. Hoje
    /// só a DESPESAS FINANCEIRAS, e só quando ela os tem — DIVERGENCIAS.md §28.</para>
    ///
    /// <para><b>O recorte não é adivinhação: é a mesma expressão que a apuração usa para
    /// formar a chave da linha.</b> Cada consulta de despesas monta
    /// `decode(AntesLF,'N', CODCONTA, &lt;coluna da dimensão&gt;) as GRUPOCONTA` — `codgrupo`
    /// em Grupo de Contas, `codccprinc` em C. Custo Principal, `CODCENTROCUSTO` em Centro
    /// de Custo, e `CODCONTA` puro em Conta Gerencial. É exatamente o que os exemplos da
    /// 9815 mostram: `CODCCPRINC` nas linhas com `AntesLF = 'S'` e `CODCONTA` nas órfãs.</para>
    ///
    /// <para>Como o bloco da linha clicada já diz o `AntesLF`, o valor do recorte é o
    /// próprio `LinhaDreDto.Chave` — que é o `GRUPOCONTA` daquela linha. Só a coluna varia,
    /// e ela vem de <see cref="ColunaDoRecorte"/>.</para>
    ///
    /// <para><b>A data do filtro acompanha o regime</b>, como na apuração: caixa usa
    /// `nvl(DTPAGTO, DTVENC)` e competência usa `DTCOMPETENCIA` pura. O exemplo da 9815 é
    /// em caixa; sem parametrizar, o detalhamento em competência listaria outro conjunto de
    /// lançamentos e não fecharia com a linha. A expressão vem de
    /// <see cref="Application.Features.DreGerencial.RegimeDre.ExpressaoFiltro"/>, a mesma
    /// que as consultas de despesas usam.</para>
    ///
    /// <para><b>{5} e {6} são o filtro por fornecedor</b>, e são os MESMOS fragmentos da
    /// apuração — a diferença é o que cada um carrega. Lá, `{4}` soma o valor exclusivo;
    /// aqui, `{5}` marca o lançamento com `1 AS EXCLUSIVO` e deixa o valor intacto, porque
    /// esta tela mostra o lançamento como ele é. O rateio é aplicado depois, sobre o que
    /// não está marcado.</para>
    ///
    /// <para>`{6}` é idêntico ao `{5}` da apuração: tira do detalhe os centros que
    /// pertencem a outro fornecedor, para a tela não listar despesa que a célula não
    /// contou.</para>
    ///
    /// <para>Binds: {5} fornecedores (duas listas, na coluna), {0} predicado dos dois
    /// blocos, {1} filiais do financeiro, {6} fornecedores (duas listas, no WHERE),
    /// {4} expressão de data com :dtIni1/:dtFim1, {2} filiais da venda de ativo,
    /// :dtIni2/:dtFim2, {3} coluna do recorte, e o bind :chave com o valor.</para>
    /// </summary>
    public const string Lancamentos = """
        SELECT RECNUM, EXCLUSIVO, CODFILIAL, CODCCPRINC, DESCCCPRINC,
               CODCENTROCUSTO, DESCCENTROCUSTO, CODGRUPO, GRUPO, CODCONTA, CONTA,
               NUMTRANS, NUMNOTA, DUPLIC, INDICE, CODPROJETO, CODFORNEC, FORNECEDOR,
               DTLANC, DTCOMPETENCIA, DTCOMPENSACAO, DTPAGTO, HISTORICO, VPAGO,
               NUMBANCO, NUMCHEQUE, NUMBORDERO, NUMSEQBORDERO, NUMCHEQUE2,
               LOCALIZACAO, NOMEFUNC, NOMEFUNCBAIXA, NUMCAR,
               DTRECLASSIFIC, CODFUNCRECLASSIFIC,
               DTESTORNOBAIXA, CODROTINABAIXA, DTVENC
          FROM (
                SELECT FIN.RECNUM, {5} FIN.INDICE, FIN.CODFILIAL,
                       CCPrinc.codccprinc AS CODCCPRINC,
                       CCPrinc.codccprinc || ' - ' || CCPrinc.DescCCPrinc AS DESCCCPRINC,
                       DECODE(RC.valor,NULL, DECODE(CT.usarateiocentrocusto,'S',NVL(CC.codigocentrocusto,9998),9999) ,NVL(CC.codigocentrocusto,9998)) AS CODCENTROCUSTO,
                       DECODE(RC.valor,NULL, DECODE(CT.usarateiocentrocusto,'S',NVL(CC.DESCRICAO,'NÃO INFORMADO'),'NÃO USA CENTRO DE CUSTO') ,NVL(CC.DESCRICAO,'NÃO INFORMADO')) AS DESCCENTROCUSTO,
                       GR.codgrupo AS CODGRUPO,
                       GR.codgrupo || ' - ' || GR.GRUPO AS GRUPO,
                       TO_NUMBER(FIN.CODCONTA) AS CODCONTA,
                       CT.CONTA || '  [' || FIN.CODCONTA || ']' AS CONTA,
                       (SELECT max(numcarreg) FROM PCMOVCR WHERE numlanc = FIN.RECNUM) AS NUMCAR,
                       FIN.numtrans AS NUMTRANS, FIN.NUMNOTA, FIN.Duplic AS DUPLIC,
                       FIN.codprojeto AS CODPROJETO, FIN.dtcompetencia AS DTCOMPETENCIA,
                       (SELECT PCMOVCR.DTCOMPENSACAO FROM PCMOVCR
                         WHERE PCMOVCR.NUMTRANS = FIN.NUMTRANS AND ROWNUM = 1) AS DTCOMPENSACAO,
                       SUBSTR(CONCAT(CONCAT(TRIM(FIN.HISTORICO), '. '), TRIM(FIN.HISTORICO2)),0,200) AS HISTORICO,
                       DECODE(RC.valor,NULL,NVL(FIN.VPAGO,0)*(-1),NVL(RC.valor,FIN.VPAGO)*(-1)) AS VPAGO,
                       FIN.CODFORNEC, fin.dtlanc AS DTLANC, FIN.DTPAGTO,
                       FIN.NUMBANCO, FIN.NumCheque AS NUMCHEQUE, FIN.numbordero AS NUMBORDERO,
                       FIN.numseqbordero AS NUMSEQBORDERO, FIN.NUMCHEQUE2,
                       FIN.LOCALIZACAO, FIN.NOMEFUNC,
                       DECODE(FIN.TIPOPARCEIRO,
                         'F', (SELECT decode(cgc,'22078221000115',FANTASIA,FORNECEDOR) FROM PCFORNEC WHERE CODFORNEC = FIN.CODFORNEC),
                         'R', (SELECT NOME FROM PCUSUARI WHERE CODUSUR = FIN.CODFORNEC),
                         'C', (SELECT CLIENTE FROM PCCLIENT WHERE CODCLI = FIN.CODFORNEC),
                         'M', (SELECT nome FROM pcempr WHERE matricula = FIN.CODFORNEC),
                         'OUTROS') AS FORNECEDOR,
                       FIN.DTRECLASSIFIC, FIN.CODFUNCRECLASSIFIC,
                       (SELECT NOME FROM PCEMPR WHERE MATRICULA = FIN.CODFUNCBAIXA) AS NOMEFUNCBAIXA,
                       -- Só para a tela poder OCULTAR, nunca para filtrar aqui: o checkbox
                       -- "Ocultar baixas estornadas e da rotina 737" do modal decide o que
                       -- some, e a consulta continua trazendo tudo o que a linha do DRE soma.
                       FIN.DTESTORNOBAIXA,
                       TO_CHAR(FIN.CODROTINABAIXA) AS CODROTINABAIXA,
                       -- O vencimento, para a tela dos títulos EM ABERTO (Provisionado,
                       -- 14/10/2026): é dele que sai a coluna "Dias em atraso".
                       FIN.DTVENC
                  FROM PCCONTA CT, PCGRUPO GR, PCCENTROCUSTO CC, @@RATEIO_RC@@ RC,
                       (SELECT RECNUM, CODFILIAL, numtrans, NUMNOTA, Duplic, codprojeto,
                               dtcompetencia, dtlanc, DTVENC, DTPAGTO, nvl(VPAGO,VALOR) AS VPAGO,
                               INDICE, @@CODCONTA_LANC@@, TIPOPARCEIRO, DTRECLASSIFIC, CODFUNCRECLASSIFIC,
                               historico, HISTORICO2, NUMBANCO, NumCheque, numbordero,
                               numseqbordero, NUMCHEQUE2, LOCALIZACAO, NOMEFUNC, CODFORNEC,
                               CODFUNCBAIXA, DTESTORNOBAIXA, CODROTINABAIXA
                          FROM PCLANC
                         WHERE DTPAGTO IS NOT NULL) FIN,
                       (SELECT '99' AS codccprinc, 'NÃO USA/NÃO INFORMADO' AS DescCCPrinc FROM DUAL
                        UNION
                        select CodigoCentroCusto as codccprinc, DESCRICAO as DescCCPrinc
                        from PCCENTROCUSTO where CodigoCentroCusto not like '%.%') CCPrinc
                 WHERE FIN.CODCONTA = CT.CODCONTA
                   AND CT.GRUPOCONTA >= 200
                   AND FIN.codfilial IN ({1})
                   AND FIN.RECNUM   = RC.RECNUM   (+)
                   AND FIN.CODCONTA = RC.CODCONTA (+)
                   AND CT.grupoconta = GR.codgrupo (+)
                   AND RC.codigocentrocusto = cc.codigocentrocusto (+)
                   AND SUBSTR(NVL(cc.codigocentrocusto,'99'), 1, INSTR(NVL(cc.codigocentrocusto,'99') || '.', '.') - 1) = CCPrinc.codccprinc (+)
                   AND FIN.historico NOT LIKE 'REF.CANCEL.BORDERO JA BAIXADO'
                   AND NOT EXISTS (SELECT recnumadiantamento FROM pclancadiantfornec
                                    WHERE recnumpagto IS NOT NULL AND dtestorno IS NULL
                                      AND recnumadiantamento = fin.recnum)
                   -- Os dois filtros abaixo são os da APURAÇÃO, não os do trace do
                   -- detalhamento da 9815 — as duas telas dela discordam aqui, pela
                   -- terceira vez neste levantamento. Ver ../../../../docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md §4.
                   --
                   -- A 9815 tem `DTESTORNOBAIXA IS NULL` só no detalhamento, e isso
                   -- escondia lançamentos que a linha do DRE conta: 25 em VENDAS, e um
                   -- par de ±36.726,00 em RATEIO DESP. CORPORATIVAS que, por cair um em
                   -- cada bloco, fazia as duas linhas errarem em sentidos opostos e o
                   -- total geral continuar fechando. O filtro saiu.
                   --
                   -- `EPCPARDRE_NAOEXIBIR` é o inverso: a 9815 tem só na apuração, e sem
                   -- ele o detalhamento mostrava contas que o DRE esconde de propósito.
                   AND FIN.CODCONTA NOT IN (SELECT codconta FROM EPCPARDRE_NAOEXIBIR)
                   {0}
                   {6}
                   AND {4} BETWEEN :dtIni1 AND :dtFim1
                UNION ALL
                SELECT 0, 0, 'A', fin.codfilial, '8501', '8501 - RECEITA VENDA ATIVO',
                       '8501', 'RECEITA VENDA ATIVO',
                       GR.codgrupo, GR.codgrupo || ' - ' || GR.GRUPO,
                       CT.CODCONTA, CT.CONTA, NULL,
                       fin.numtrans, nf.numnota, fin.prest, NULL, nf.dtsaida, fin.dtpag,
                       (SELECT max(PCPRODCIAP.DESCRICAO) FROM PCMOVCIAP, PCPRODCIAP
                         WHERE PCMOVCIAP.CODPROD = PCPRODCIAP.CODPROD
                           AND PCMOVCIAP.NUMTRANSVENDA = nf.numtransvenda),
                       fin.valor, nf.codcli, fin.dtemissao, fin.dtpag,
                       fin.codbanco, NULL, NULL, NULL, NULL,
                       NULL, UPPER(fin.funclanc), nf.cliente, NULL, NULL, NULL,
                       NULL, NULL,
                       fin.dtvenc
                  FROM pcnfsaid nf, pcprest fin, PCCONTA CT, PCGRUPO GR
                 WHERE nf.numnota = fin.duplic
                   AND nf.numtransvenda = fin.numtransvenda
                   AND ct.codconta = 4000004
                   AND CT.grupoconta = GR.codgrupo (+)
                   AND condvenda = 0 AND nf.vltotal > 0
                   AND nvl(nf.obs,'X') NOT LIKE '%CANCELADA%'
                   AND nf.dthoracancelamentosefaz IS NULL
                   AND fin.codcob <> 'DESD' AND fin.dtcancel IS NULL
                   AND fin.dtpag BETWEEN :dtIni2 AND :dtFim2
                   AND nf.codfilial IN ({2})
               )
         WHERE {3} = :chave
         {7}
         -- A ordem e a da 9815, conferida na exportacao de RECEITAS FINANCEIRAS:
         -- contas em ordem ALFABETICA, nao por codigo, e os lancamentos por valor
         -- DECRESCENTE dentro de cada conta. A mesma regra explica os dois sinais —
         -- nas receitas vai de 44.000,97 a 0,01, e nas despesas de -87,28 a -2.912,90.
         ORDER BY CODCCPRINC, CONTA, VPAGO DESC
        """;

    /// <summary>
    /// Coluna do recorte final de <see cref="Lancamentos"/>, para o `{3}`.
    ///
    /// <para>Espelha o `decode(AntesLF, ...)` que cada consulta de despesas usa para formar
    /// `GRUPOCONTA`. <b>Se as duas expressões divergirem, o detalhamento passa a recortar
    /// por uma chave diferente da que somou a linha</b> — e o total deixa de fechar sem que
    /// nada quebre. Qualquer mexida em `Despesas*` tem que passar por aqui.</para>
    ///
    /// <para>Comparação em texto dos dois lados: `GRUPOCONTA` é texto na apuração, e
    /// converter código de cadastro para número é o erro que derrubou o Centro de Custo na
    /// 9815 (`docs/plataforma/CONVENCOES_ORACLE.md`).</para>
    /// </summary>
    public static string ColunaDoRecorte(string analise, bool orfa)
    {
        // Órfã é `AntesLF = 'N'` em todas as dimensões, e ali o decode devolve CODCONTA.
        if (orfa) return "TO_CHAR(CODCONTA)";

        return analise switch
        {
            // A 3000165 (INDENIZACAO DE MERC. VENC. E AVARIA) não se colapsa no grupo 300:
            // `DespesasGrupoDeContas` a agrupa pela conta desde 14/09/2026. Até 08/10 este
            // recorte não sabia disso — a linha da indenização abria vazia e os 180.750,15
            // dela apareciam em `Despesas Adm e Vendas` pós-operacional. Achado pela dc6.
            "grupo-contas"     => "TO_CHAR(CASE WHEN CODCONTA = 3000165 THEN CODCONTA ELSE CODGRUPO END)",
            "conta-gerencial"  => "TO_CHAR(CODCONTA)",
            "ccusto-principal" => "NVL(CODCCPRINC,'99')",
            "centro-custo"     => "TO_CHAR(CODCENTROCUSTO)",
            _ => throw new ArgumentOutOfRangeException(
                     nameof(analise), analise, "Dimensão sem coluna de recorte definida."),
        };
    }

    /// <summary>
    /// Predicado do bloco, para o `{0}` de <see cref="Lancamentos"/>.
    ///
    /// <para>Nada do usuário vira SQL: a lista de blocos é fechada, o texto de cada um é
    /// constante, e o que não estiver nela lança. É o que mantém a montagem por concatenação
    /// longe de injeção.</para>
    /// </summary>
    public static string PredicadoDoBloco(string bloco)
    {
        // O BLOCO OPERACIONAL inclui as contas subidas (`@@OU_CONTA_SUBIDA@@`): a linha
        // ADMINISTRATIVO soma a Manutencao De Veiculos do centro 1001 desde 08/10/2026, e o
        // duplo clique nela tem de listar esses lançamentos. Os outros dois blocos ficam com
        // o texto de antes — as contas subidas não estão no `EPCPARDRE`, então o `not in`
        // da órfã já as admite, e o `in` do pós-operacional já as recusa.
        if (bloco == "operacional")
        {
            return """
                       AND (FIN.CODCONTA in (SELECT codgruconta FROM EPCPARDRE
                                               WHERE codgruconta > 0
                                                 AND id < (SELECT ID FROM EPCPARDRE
                                                            WHERE upper(grupo) LIKE 'LUCRO LIQUIDO'))
                            @@OU_CONTA_SUBIDA@@)
                       AND (FIN.CODCONTA in (SELECT codgruconta FROM EPCPARDRE
                                               WHERE id < (SELECT ID FROM EPCPARDRE
                                                            WHERE upper(grupo) LIKE 'RESULTADO OPERACIONAL'))
                            @@OU_CONTA_SUBIDA@@)
               """;
        }

        // OS DOIS LADOS do RESULTADO OPERACIONAL: a primeira metade do operacional, sem a
        // segunda. As contas subidas entram pelo mesmo motivo.
        if (bloco == "antes-do-lucro")
        {
            return """
                       AND (FIN.CODCONTA in (SELECT codgruconta FROM EPCPARDRE
                                               WHERE codgruconta > 0
                                                 AND id < (SELECT ID FROM EPCPARDRE
                                                            WHERE upper(grupo) LIKE 'LUCRO LIQUIDO'))
                            @@OU_CONTA_SUBIDA@@)
               """;
        }

        var (ll, ro) = bloco switch
        {
            "pos-operacional" => ("in", "not in"),
            "orfa"            => ("not in", "not in"),
            _ => throw new ArgumentOutOfRangeException(nameof(bloco), bloco, "Bloco inválido."),
        };

        return $"""
                       AND FIN.CODCONTA {ll} (SELECT codgruconta FROM EPCPARDRE
                                               WHERE codgruconta > 0
                                                 AND id < (SELECT ID FROM EPCPARDRE
                                                            WHERE upper(grupo) LIKE 'LUCRO LIQUIDO'))
                       AND FIN.CODCONTA {ro} (SELECT codgruconta FROM EPCPARDRE
                                               WHERE id < (SELECT ID FROM EPCPARDRE
                                                            WHERE upper(grupo) LIKE 'RESULTADO OPERACIONAL'))
               """;
    }
    /// <summary>
    /// Imposto por produto — a tela de `(-) ST`, `(-) PIS` e `(-) COFINS`.
    ///
    /// <para>Mesmo formato da tela de devolução por motivo: um eixo de agrupamento, a
    /// contagem de notas, o valor e a participação. Aqui o eixo é o <b>produto</b>, porque
    /// ST é imposto de item — nasce da classificação fiscal da mercadoria —, e é nesse
    /// eixo que a pergunta "por que subiu" costuma ter resposta.</para>
    ///
    /// <para><b>Os filtros são os da consulta de faturamento, copiados ao pé da letra.</b>
    /// É isso que faz o total desta tela fechar com a linha do DRE: qualquer critério a
    /// mais ou a menos aqui e a soma passa a ser de outro conjunto de notas. As duas
    /// pontas foram medidas na `dc12`.</para>
    ///
    /// <para><c>VENDAS</c> e <c>DEVOLUCOES</c> somam <b>imposto + FECP</b> no mesmo número,
    /// como a apuração faz — a linha do DRE é
    /// <c>(imposto+FECP das vendas) − (imposto+FECP das devoluções)</c>. Separar os dois
    /// aqui daria uma tela que não fecha com a linha que ela detalha.</para>
    ///
    /// <para><b>Aliases sem underscore</b>: o Dapper não os ignora, e a coluna sairia
    /// zerada em silêncio. Ver `docs/rotinas/9815-dre-gerencial/DIVERGENCIAS.md`, armadilha 4.</para>
    ///
    /// <para>Binds: {0} a expressão do imposto nas vendas, {1} filiais das vendas,
    /// :dtIni1/:dtFim1; {2} a expressão nas devoluções, {3} filiais das devoluções,
    /// :dtIni2/:dtFim2. As expressões vêm de <see cref="ExpressaoDoImposto"/>, que só
    /// devolve constante — nada aqui é montado a partir do que chega na requisição.</para>
    ///
    /// <para><b>{4} e {5} são o filtro por fornecedor</b>, depois das filiais de cada bloco.
    /// As três linhas de imposto saem do item vendido, como a receita, e por isso filtram
    /// pelo mesmo `PR.CODFORNEC` e fecham com a célula.</para>
    /// </summary>
    public const string ImpostoPorProduto = """
        -- Os nomes da subconsulta terminam em ITEM, e os de fora nao. Nao e enfeite:
        -- com `SUM(VENDAS) AS VENDAS`, o `ORDER BY SUM(VENDAS - DEVOLUCOES)` resolve
        -- VENDAS como o ALIAS DE SAIDA, e a expressao vira SUM(SUM(...)). O Oracle
        -- recusa com ORA-00935, "funcao de grupo aninhada muito profundamente" — uma
        -- mensagem que manda procurar SUM dentro de SUM no texto, onde nao ha nenhum.
        SELECT CODPROD, PRODUTO,
               SUM(QDENFITEM)                       AS QDENF,
               SUM(VENDASITEM)                      AS VENDAS,
               SUM(DEVOLUCOESITEM)                  AS DEVOLUCOES,
               SUM(VENDASITEM - DEVOLUCOESITEM)     AS LIQUIDO
          FROM (
                SELECT PR.CODPROD AS CODPROD, PR.DESCRICAO AS PRODUTO,
                       COUNT(DISTINCT NF.NUMNOTA)  AS QDENFITEM,
                       SUM({0} * MV.qt)            AS VENDASITEM,
                       0                           AS DEVOLUCOESITEM
                  FROM PCNFSAID NF, PCMOV MV, PCMOVCOMPLE MVC, PCPRODUT PR,
                       (SELECT clie.codcli, ce.codfil, ce.mostra_dre
                          FROM cliente_especial ce, pcclient clie
                         WHERE clie.codcliprinc = ce.codcli) esp
                 WHERE NF.numtransvenda = MV.numtransvenda
                   AND mv.numtransitem  = mvc.numtransitem (+)
                   AND MV.CODPROD       = PR.CODPROD
                   AND NF.codcli        = esp.codcli (+)
                   AND NF.CODFILIAL     = esp.codfil (+)
                   AND MV.DTCANCEL      IS NULL
                   AND NF.DTCANCEL      IS NULL
                   AND MV.CODFISCAL IN (5102,5502,5114,5115,5403,6403,5405,5117,5119,5910,5922,
                                        6108,6922,6102,6114,6115,6117,6119,6404,6910)
                   AND ( (NVL(NF.VLTABELA,0) > 0) OR (NVL(NF.VLTOTGER,0) > 0)
                      OR (NVL(NF.VLTOTAL,0) > 0)  OR (NVL(NF.VLCUSTOFIN,0) > 0) )
                   AND ( (NF.CONDVENDA IN (1,3,5,6,8)) OR (NF.ESPECIE = 'CO') )
                   AND NF.DTSAIDA BETWEEN :dtIni1 AND :dtFim1
                   AND NF.CODFILIAL IN ({1})
                   {4}
                   AND ( (nvl(esp.mostra_dre,'S') = 'S') OR (NF.CONDVENDA IN (5)) )
                   AND nvl(PR.codsec,0) <> @@SECAO_SEM_CUSTO@@
                 GROUP BY PR.CODPROD, PR.DESCRICAO
                UNION ALL
                SELECT PR.CODPROD, PR.DESCRICAO,
                       COUNT(DISTINCT NFE.NUMNOTA),
                       0,
                       SUM({2} * MV.qt)
                  FROM PCNFENT NFE, PCMOV MV, PCMOVCOMPLE MVC, PCPEDC PED, PCPRODUT PR,
                       (SELECT clie.codcli, ce.codfil, ce.mostra_dre
                          FROM cliente_especial ce, pcclient clie
                         WHERE clie.codcliprinc = ce.codcli) esp
                 WHERE NFE.numnota     = MV.numnota      (+)
                   AND NFE.numtransent = MV.numtransent  (+)
                   AND mv.numtransitem = mvc.numtransitem (+)
                   AND NFE.codfornec   = esp.codcli      (+)
                   AND NFE.CODFILIAL   = esp.codfil      (+)
                   AND MV.numped       = PED.numped      (+)
                   AND MV.CODPROD      = PR.CODPROD
                   AND nvl(PED.CONDVENDA,1) IN ('1','3','5','6','8')
                   -- Data ANTES da filial nos dois blocos, como em `ReceitaPorCliente`.
                   -- Com bind posicional a ordem no SQL é a ordem dos parâmetros, e duas
                   -- consultas irmãs com ordens diferentes é armadilha para quem copiar
                   -- o repositório de uma para a outra.
                   AND NFE.DTENT BETWEEN :dtIni2 AND :dtFim2
                   AND NFE.CODFILIAL IN ({3})
                   {5}
                   AND NFE.TIPODESCARGA IN ('6','7')
                   AND MV.DTCANCEL IS NULL
                   AND (NVL(NFE.OBS,'X') <> 'NF CANCELADA')
                   AND MV.CODFISCAL IN (1202,1411,1949,2202,2411,2949)
                   AND MV.CODSEC <> @@SECAO_SEM_CUSTO@@
                 GROUP BY PR.CODPROD, PR.DESCRICAO
               )
         GROUP BY CODPROD, PRODUTO
        HAVING SUM(VENDASITEM - DEVOLUCOESITEM) <> 0
         ORDER BY SUM(VENDASITEM - DEVOLUCOESITEM) DESC
        """;

    /// <summary>
    /// A expressão de cada imposto, exatamente como a consulta de faturamento a escreve.
    ///
    /// <para><b>Lista fechada, e é a única forma de expressão entrar no SQL.</b> O tipo
    /// chega na requisição; o que vai para a consulta é uma destas constantes, escolhida
    /// por comparação. Nada é concatenado a partir do que o cliente mandou.</para>
    /// </summary>
    public static string ExpressaoDoImposto(string imposto, bool devolucao) => imposto switch
    {
        // ST e FECP no mesmo número, como no DRE.
        "st" => "(nvl(MV.st,0) + nvl(MVC.vlfecp,0))",
        "pis" => "( mv.VLPIS - (mv.custocont * mv.PERPIS/100) )",
        "cofins" => "( mv.vlcofins - (mv.custocont * mv.PERCOFINS/100) )",
        _ => throw new ArgumentOutOfRangeException(
            nameof(imposto), imposto, "Imposto não reconhecido. Aceitos: st, pis, cofins."),
    };

}
