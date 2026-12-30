namespace Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

/// <summary>
/// O pré-pedido da pré-compra (spec <c>docs/superpowers/specs/2026-12-11-simulador-gravar-pre-pedido-design.md</c>).
/// Escreve SÓ em <c>TAB_PRE_PEDIDO_CAB</c>, <c>_ITEM</c>, <c>_PRAZO</c> e <c>_TERMO</c> e chama a
/// <c>STP_VALIDA_CAB_PEDIDO_COMPRA</c>; nenhuma <c>PC*</c> (o guarda sp54 confere). Binds posicionais
/// (<c>BindByName = false</c>): a ordem dos parâmetros é a dos placeholders.
/// </summary>
public static class PrePedidoQueries
{
    /// <summary>
    /// A conta de UM item com o <c>PCEST</c> de hoje (D12, D13, D19): a mesma de
    /// <c>client-new-kpi/lib/stEntrada.ts</c>, 6 casas. O <c>NUMBER</c> do Oracle é decimal exato, como o
    /// <c>decimalExato</c> do front.
    /// <list type="bullet">
    /// <item>NET não digitado (<c>:pNet</c> nulo): <c>C = VLULTPCOMPRA</c>; ST = <c>C × (1+iva) × int − C × ext</c>;
    /// NET = <c>C − ST</c>; IPI = <c>C × ipi</c>.</item>
    /// <item>NET digitado <c>N</c>: ST = <c>(N + N × ipi) × (1+iva) × int − N × ext</c>; custo = <c>N + ST</c>;
    /// IPI = <c>N × ipi</c>.</item>
    /// </list>
    /// <para>O trecho entre <c>-- conta:inicio</c> e <c>-- conta:fim</c> é o MESMO texto do bloco 4 da
    /// <c>sp52_conta_e_stp.sql</c>, que o Gabriel roda contra os casos de
    /// <c>casos_da_conta_pre_pedido.json</c> (o sp54 confere que não divergem). Sem linha = o produto
    /// não tem <c>PCEST</c> na filial.</para>
    /// <para>Binds: <c>:pNet</c> (NUMBER, nulo = não digitado), <c>:pIpi</c> (NUMBER), <c>:pProd</c>, <c>:pFilial</c>.</para>
    /// </summary>
    public const string ContaDoItem = """
        WITH A AS (
            SELECT E.CODPROD                         AS CODPROD,
                   P.CODFORNEC                       AS CODFORNECPRODUTO,
                   NVL(E.VLULTPCOMPRA, 0)            AS VLULTPCOMPRA,
                   NVL(E.IVAULTENT, 0)               AS PERCIVA,
                   NVL(E.ALIQICMS1ULTENT, 0)         AS PERCALIQINT,
                   NVL(E.ALIQICMS2ULTENT, 0)         AS PERCALIQEXT,
                   CAST(:pNet AS NUMBER)             AS NETDIG,
                   NVL(CAST(:pIpi AS NUMBER), 0)     AS PIPI
              FROM PCEST E
              JOIN PCPRODUT P ON P.CODPROD = E.CODPROD
             WHERE E.CODPROD = :pProd
               AND E.CODFILIAL = :pFilial
        ),
        -- conta:inicio
        B AS (
            SELECT A.*,
                   CASE WHEN A.NETDIG IS NULL
                        THEN ROUND(A.VLULTPCOMPRA * (1 + A.PERCIVA / 100) * A.PERCALIQINT / 100
                                   - A.VLULTPCOMPRA * A.PERCALIQEXT / 100, 6)
                        ELSE ROUND((A.NETDIG + A.NETDIG * A.PIPI / 100) * (1 + A.PERCIVA / 100) * A.PERCALIQINT / 100
                                   - A.NETDIG * A.PERCALIQEXT / 100, 6)
                   END AS STENTRADA
              FROM A
        )
        SELECT B.CODPROD                                                         AS CODPROD,
               B.CODFORNECPRODUTO                                               AS CODFORNECPRODUTO,
               B.VLULTPCOMPRA                                                    AS VLULTPCOMPRA,
               B.PERCIVA                                                         AS PERCIVA,
               B.PERCALIQINT                                                     AS PERCALIQINT,
               B.PERCALIQEXT                                                     AS PERCALIQEXT,
               CASE WHEN B.NETDIG IS NULL THEN B.VLULTPCOMPRA ELSE B.NETDIG + B.STENTRADA END AS CUSTO,
               CASE WHEN B.NETDIG IS NULL THEN B.VLULTPCOMPRA - B.STENTRADA ELSE B.NETDIG END AS NET,
               B.STENTRADA                                                       AS STENTRADA,
               ROUND(B.STENTRADA, 4)                                             AS VLST4,
               ROUND(NVL(B.NETDIG, B.VLULTPCOMPRA) * B.PIPI / 100, 6)           AS VLIPI
          FROM B
        -- conta:fim
        """;

    /// <summary>
    /// Os planos de pagamento do quadro de gravação (D5), ordenados pelo código. As colunas saíram
    /// da sp52, bloco 3 (11/12/2026). O plano excluído (<c>DTEXCLUSAO</c> preenchida) não é
    /// oferecido; se for o padrão do fornecedor, o quadro abre sem plano marcado.
    /// </summary>
    public const string PlanosDePagamento = """
        SELECT P.CODPARCELA          AS CODIGO,
               NVL(TRIM(P.DESCRICAO), TO_CHAR(P.CODPARCELA)) AS DESCRICAO
          FROM PCPARCELASC P
         WHERE P.DTEXCLUSAO IS NULL
         ORDER BY P.CODPARCELA
        """;

    /// <summary>
    /// O plano padrão do fornecedor, que o quadro já deixa marcado (D5). Nenhuma linha quando o
    /// fornecedor não existe; <c>CODPARCELA</c> nulo quando ele não tem plano.
    /// Bind: <c>:pFornec</c>.
    /// </summary>
    public const string PlanoDoFornecedor = """
        SELECT F.CODPARCELA AS CODPARCELA
          FROM PCFORNEC F
         WHERE F.CODFORNEC = :pFornec
        """;

    /// <summary>
    /// O plano existe e não foi excluído (spec 7.3: <c>CODPLPAG</c> existente na <c>PCPARCELASC</c>).
    /// Bind: <c>:pPlPag</c>.
    /// </summary>
    public const string PlanoExiste = """
        SELECT COUNT(*)
          FROM PCPARCELASC P
         WHERE P.CODPARCELA = :pPlPag
           AND P.DTEXCLUSAO IS NULL
        """;

    /// <summary>
    /// A margem do produto na tabela de preço da região: o mínimo que a trava da margem aceita (spec
    /// 2026-12-22-simulador-trava-da-margem). O mesmo <c>NVL(MARGEM,0)</c> da consulta da grade. Sem
    /// linha = o produto não tem preço na região. Binds, nesta ordem: <c>:pProd</c>, <c>:pRegiao</c>.
    /// </summary>
    public const string MargemDaTabela = """
        SELECT NVL(TP.MARGEM, 0)
          FROM PCTABPR TP
         WHERE TP.CODPROD = :pProd
           AND TP.NUMREGIAO = :pRegiao
        """;

    /// <summary>
    /// O próximo número, como a 9815: <c>max + 1</c>, sem sequence (sp44). Dois ao mesmo tempo pegam
    /// o mesmo; o segundo bate no <c>ORA-00001</c> do cabeçalho e o repositório tenta de novo.
    /// </summary>
    public const string ProximoNumero = """
        SELECT NVL(MAX(C.CODPREPEDIDO), 0) + 1
          FROM TAB_PRE_PEDIDO_CAB C
        """;

    /// <summary>
    /// O cabeçalho (spec 7.3). <c>POSICAO 'L'</c>; exportação, cancelamento e liberação nulos.
    /// Binds, nesta ordem: <c>:pNum, :pFornec, :pPlPag, :pFunc, :pObs1, :pObs2, :pObs3, :pObs4</c>.
    /// </summary>
    public const string InserirCabecalho = """
        INSERT INTO TAB_PRE_PEDIDO_CAB
               (CODPREPEDIDO, CODFORNEC, CODPLPAG, CODFUNCLANC, DTLANC, POSICAO, OBS1, OBS2, OBS3, OBS4)
        VALUES (:pNum, :pFornec, :pPlPag, :pFunc, SYSDATE, 'L', :pObs1, :pObs2, :pObs3, :pObs4)
        """;

    /// <summary>
    /// Um item (spec 7.3). Bonificação, frete, seguro, despesas, ST fora da nota e pauta zerados
    /// (D4; sp50), <c>TIPOCALCST 'N'</c> (D16), <c>QT_SUGERIDA</c> nula (D10).
    /// Binds, nesta ordem: <c>:pNum, :pNroItem, :pProd, :pFilial, :pQt, :pPrCompra, :pPrNet,
    /// :pPrFinal, :pVlSt, :pVlIpi, :pIva, :pAliqInt, :pAliqExt</c>.
    /// </summary>
    public const string InserirItem = """
        INSERT INTO TAB_PRE_PEDIDO_ITEM
               (CODPREPEDIDO, NROITEM, CODPROD, CODFILIAL, QTPEDIDA,
                PRCOMPRA, PRNET, PRFINAL,
                VLST, VLIPI, PERCIVA, PERCALIQINT, PERCALIQEXT,
                BNFDIN, BNFDIN_PERC, BNFMERC, BNFMERC_PERC,
                VLFRETE, VLSEGURO, VLDESPFIN, VLOUTRASDESP,
                VLFRETE_NF, VLSEGURO_NF, VLDESPFIN_NF, VLOUTRASDESP_NF,
                VLST_FORANF, VLPAUTA, TIPOCALCST, QT_SUGERIDA)
        VALUES (:pNum, :pNroItem, :pProd, :pFilial, :pQt,
                :pPrCompra, :pPrNet, :pPrFinal,
                :pVlSt, :pVlIpi, :pIva, :pAliqInt, :pAliqExt,
                0, 0, 0, 0,
                0, 0, 0, 0,
                0, 0, 0, 0,
                0, 0, 'N', NULL)
        """;

    /// <summary>
    /// O plano de uma filial (prazo por filial, spec 2026-12-16, P2 e P4): uma linha por filial, sempre,
    /// na transação da gravação. Só INSERT: nada a altera nem apaga (P9).
    /// Binds, nesta ordem: <c>:pNum, :pFilial, :pPlPag</c>.
    /// </summary>
    public const string InserirPrazo = """
        INSERT INTO TAB_PRE_PEDIDO_PRAZO (CODPREPEDIDO, CODFILIAL, CODPLPAG)
        VALUES (:pNum, :pFilial, :pPlPag)
        """;

    /// <summary>
    /// Um termo de negociação (spec 2026-12-29, T5 e T6): uma linha por termo, com o JSON no CLOB, na transação da
    /// gravação. Só INSERT: nada a altera nem apaga.
    /// Binds, nesta ordem: <c>:pNum, :pNroTermo, :pFilial, :pDados</c>.
    /// </summary>
    public const string InserirTermo = """
        INSERT INTO TAB_PRE_PEDIDO_TERMO (CODPREPEDIDO, NROTERMO, CODFILIAL, DADOS)
        VALUES (:pNum, :pNroTermo, :pFilial, :pDados)
        """;

    /// <summary>
    /// A STP que a 9815 chama ao gravar (D9). Hoje só conta itens acima da sugestão; o UPDATE da
    /// posição e o COMMIT dela estão comentados (sp52, bloco 5). Bind: <c>:pNum</c>.
    /// </summary>
    public const string ChamarStp = """
        BEGIN STP_VALIDA_CAB_PEDIDO_COMPRA(:pNum); END;
        """;

    /// <summary>A posição depois da STP. Bind: <c>:pNum</c>.</summary>
    public const string PosicaoDoCabecalho = """
        SELECT C.POSICAO
          FROM TAB_PRE_PEDIDO_CAB C
         WHERE C.CODPREPEDIDO = :pNum
        """;

    // ── Etapa 3: a lista de pré-pedidos (spec docs/superpowers/specs/2026-12-11-simulador-exportar-pre-pedido-design.md) ──

    /// <summary>
    /// A lista da 9815 (tracer de 11/12/2026, spec 7.1 e apêndice), com os literais trocados por binds:
    /// <c>{0}</c> recebe os placeholders das filiais do JWT (<c>:filial0, :filial1…</c>, por
    /// <c>string.Format</c>); depois <c>:pDe, :pAte</c> (datas, contra <c>TRUNC(DTLANC)</c>) e o número,
    /// duas vezes, por ser bind posicional (<c>:pNumero1, :pNumero2</c>; nulo = sem filtro, D18).
    /// Comprador e plano por junção interna, como a 9815 (D10). O total soma todas as filiais (D15).
    /// O guarda sp58 compara o trecho entre os marcadores com o tracer.
    /// </summary>
    public const string Lista = """
        -- lista:inicio
         SELECT cab.codprepedido, cab.posicao, forn.codcomprador, com.nome as comprador, cab.codfornec, forn.fornecedor,
                cab.codplpag, pl.descricao || ' dias' as descPrazo, cab.codfunclanc, flanc.nome as FuncLanc, cab.dtlanc,
                cab.codfuncexp, fexp.nome as FuncExp, cab.dtexp, cab.codfunccancela, fcan.nome as FuncCan, cab.dtcancela,
                cab.codfunclibera , fLIB.nome as FuncLibera,  cab.dtlibera, cab.OBS1, cab.OBS2, cab.OBS3, cab.OBS4,
                cab.motivopos, (select sum(qtpedida*prfinal) from TAB_PRE_PEDIDO_ITEM item where item.codprepedido =  cab.codprepedido) as Total
           FROM tab_pre_pedido_cab cab, pcfornec forn, pcempr com, pcparcelasc pl, pcempr flanc,  pcempr fexp,  pcempr fcan,  pcempr fLIB
          WHERE cab.codfornec      = forn.codfornec
            AND forn.codcomprador  = com.matricula
            AND cab.codplpag       = pl.codparcela
            AND cab.codfunclanc    = flanc.matricula (+)
            AND cab.codfuncexp     = fexp.matricula (+)
            AND cab.codfunccancela = fcan.matricula (+)
            AND cab.codfunclibera  = flib.matricula (+)
            AND cab.codprepedido in (select codprepedido from TAB_PRE_PEDIDO_ITEM where codfilial in ({0}) )
            AND TRUNC(cab.dtlanc) >= :pDe
            AND TRUNC(cab.dtlanc) <= :pAte
            AND (:pNumero1 IS NULL OR cab.codprepedido = :pNumero2)
         ORDER BY cab.codprepedido desc
        -- lista:fim
        """;

    /// <summary>
    /// Quantas linhas a <see cref="Lista"/> tem, para o total de páginas. <c>{0}</c> recebe a lista já
    /// formatada; os binds são os dela, na mesma ordem.
    /// </summary>
    public const string ContarLista = """
        SELECT COUNT(*)
          FROM (
        {0}
               )
        """;

    /// <summary>
    /// Uma página da <see cref="Lista"/>, por <c>ROWNUM</c> em duas camadas
    /// (docs/plataforma/CONVENCOES_ORACLE.md, seção 3). <c>{0}</c> recebe a lista já formatada; depois
    /// dos binds dela, <c>:pLimiteSuperior, :pLimiteInferior</c>.
    /// </summary>
    public const string PaginaDaLista = """
        SELECT *
          FROM (SELECT interna.*, ROWNUM AS RN
                  FROM (
        {0}
                       ) interna
                 WHERE ROWNUM <= :pLimiteSuperior)
         WHERE RN > :pLimiteInferior
        """;

    /// <summary>
    /// Os itens de um pré-pedido, todas as filiais (D15), com as colunas da grade que o pré-pedido grava
    /// (D19). <c>PCPRODUT</c> por junção externa: um produto sem cadastro ainda aparece, sem descrição.
    /// Bind: <c>:pNum</c>.
    /// </summary>
    public const string Itens = """
        SELECT it.codfilial  AS CodFilial,
               it.codprod    AS CodProd,
               pr.descricao  AS Descricao,
               it.prcompra   AS PrCompra,
               it.prnet      AS PrNet,
               it.vlst       AS VlSt,
               it.perciva    AS PercIva,
               it.percaliqint AS PercAliqInt,
               it.percaliqext AS PercAliqExt,
               it.qtpedida   AS QtPedida,
               it.vlipi      AS VlIpi,
               it.prfinal    AS PrFinal
          FROM TAB_PRE_PEDIDO_ITEM it
          LEFT JOIN PCPRODUT pr ON pr.codprod = it.codprod
         WHERE it.codprepedido = :pNum
         ORDER BY TO_NUMBER(it.codfilial), it.nroitem
        """;

    /// <summary>
    /// Se o pré-pedido tem item numa das filiais do JWT (D4): quem não vê nenhuma filial dele recebe 404.
    /// Binds: <c>:pNum</c>, depois <c>{0}</c> com os placeholders das filiais.
    /// </summary>
    public const string VisivelNasFiliais = """
        SELECT COUNT(*)
          FROM TAB_PRE_PEDIDO_ITEM it
         WHERE it.codprepedido = :pNum
           AND it.codfilial IN ({0})
        """;

    // ── Etapa 3: a exportação para o WinThor (spec 7.3). Escreve SÓ em PCSUGESTAOCOMPRAC, PCSUGESTAOCOMPRAI
    // e no POSICAO/CODFUNCEXP/DTEXP do TAB_PRE_PEDIDO_CAB, numa transação; sem DELETE (D5). O guarda sp58 confere. ──

    /// <summary>
    /// Trava o cabeçalho até o <c>COMMIT</c> (D12): uma segunda exportação do mesmo pré-pedido espera e
    /// depois lê <c>'E'</c>. Bind: <c>:pNum</c>.
    /// </summary>
    public const string TravarCabecalho = """
        SELECT C.POSICAO
          FROM TAB_PRE_PEDIDO_CAB C
         WHERE C.CODPREPEDIDO = :pNum
           FOR UPDATE
        """;

    /// <summary>
    /// As sugestões do pré-pedido (<c>CODEDITAL</c> = número). Antes de inserir: se há alguma, não exporta
    /// (D17). Depois: as que a exportação criou. Sem índice em <c>CODEDITAL</c> (sp56). Bind: <c>:pNum</c>.
    /// </summary>
    public const string SugestoesDoPrePedido = """
        SELECT S.NUMSUGESTAO AS NumSugestao,
               S.CODFILIAL   AS CodFilial
          FROM PCSUGESTAOCOMPRAC S
         WHERE S.CODEDITAL = :pNum
         ORDER BY TO_NUMBER(S.CODFILIAL), S.NUMSUGESTAO
        """;

    /// <summary>Quantas filiais o pré-pedido tem: o INSERT das sugestões tem de criar uma por filial. Bind: <c>:pNum</c>.</summary>
    public const string FiliaisDoPrePedido = """
        SELECT COUNT(DISTINCT IT.CODFILIAL)
          FROM TAB_PRE_PEDIDO_ITEM IT
         WHERE IT.CODPREPEDIDO = :pNum
        """;

    /// <summary>Quantos itens o pré-pedido tem: o INSERT dos itens tem de criar um por item. Bind: <c>:pNum</c>.</summary>
    public const string ItensDoPrePedido = """
        SELECT COUNT(*)
          FROM TAB_PRE_PEDIDO_ITEM IT
         WHERE IT.CODPREPEDIDO = :pNum
        """;

    /// <summary>
    /// Os produtos do pré-pedido que não estão na <c>PCPRODUT</c>: a junção do INSERT dos itens os tiraria
    /// em silêncio, e a exportação desfaz e diz quais são. Bind: <c>:pNum</c>.
    /// </summary>
    public const string ProdutosSemCadastro = """
        SELECT DISTINCT IT.CODPROD
          FROM TAB_PRE_PEDIDO_ITEM IT
         WHERE IT.CODPREPEDIDO = :pNum
           AND NOT EXISTS (SELECT 1 FROM PCPRODUT PR WHERE PR.CODPROD = IT.CODPROD)
         ORDER BY IT.CODPROD
        """;

    /// <summary>
    /// Uma sugestão por filial, o INSERT da 9815 (tracer de 08/12/2026) com bind no lugar do número:
    /// <c>NUMSUGESTAO = max + ROWNUM</c> por <c>TO_NUMBER(CODFILIAL)</c>, quem lançou e a data do lançamento.
    /// Dois ao mesmo tempo pegam o mesmo número; o segundo bate no <c>ORA-00001</c> e tenta de novo (D13).
    /// Bind: <c>:pNum</c>.
    /// </summary>
    public const string InserirSugestoes = """
        -- sugestoes:inicio
         INSERT INTO PCSUGESTAOCOMPRAC
           (numsugestao, codedital, codfornec, codfilial, codusuariosugestao, datasugestao)
         select (select nvl((select max(numsugestao) from PCSUGESTAOCOMPRAC),0) from dual)+rownum as numsugestao,
               codprepedido, codfornec, codfilial, codfunclanc, dtlanc
           from (
             SELECT distinct cab.codprepedido, cab.codfornec, it.codfilial, cab.codfunclanc, cab.dtlanc
               FROM tab_pre_pedido_cab cab, tab_pre_pedido_item it
              WHERE cab.codprepedido = it.codprepedido
                AND cab.codprepedido = :pNum
             ORDER BY cab.codprepedido, to_number(it.codfilial)
           )
        -- sugestoes:fim
        """;

    /// <summary>
    /// Os itens das sugestões, o INSERT da 9815: <c>QTSUGERIDA = QTPEDIDA</c>, <c>PCOMPRALIQSUGERIDO = PRNET</c>,
    /// o número buscado por <c>CODEDITAL</c> + <c>CODFILIAL</c> (por isso a conferência D17 antes). A junção com
    /// <c>PCPRODUT</c> tira o produto sem cadastro: o repositório confere a contagem. Bind: <c>:pNum</c>.
    /// </summary>
    public const string InserirItensDasSugestoes = """
        -- itensdasugestao:inicio
         INSERT INTO PCSUGESTAOCOMPRAI ( numsugestao, codprod, qtsugerida, pcompraliqsugerido)
         SELECT (select numsugestao from PCSUGESTAOCOMPRAC where codedital = it.codprepedido and codfilial =  it.codfilial) as numsugestao,
                it.codprod, it.qtpedida, it.prnet
           FROM tab_pre_pedido_item it, pcprodut pr
          WHERE it.codprod = pr.codprod
             AND it.codprepedido = :pNum
          ORDER BY it.codprepedido, to_number(it.codfilial)
        -- itensdasugestao:fim
        """;

    /// <summary>O pré-pedido vira Exportado, com quem exportou e quando. Binds: <c>:pFunc, :pNum</c>.</summary>
    public const string MarcarExportado = """
        UPDATE TAB_PRE_PEDIDO_CAB
           SET CODFUNCEXP = :pFunc, DTEXP = SYSDATE, POSICAO = 'E'
         WHERE CODPREPEDIDO = :pNum
        """;

    // ── Etapa 4: alterar e cancelar (spec docs/superpowers/specs/2026-12-14-simulador-alterar-cancelar-pre-pedido-design.md).
    // Leitura e dois UPDATE no TAB_PRE_PEDIDO_CAB, sem DELETE. O guarda sp62 confere. ──

    /// <summary>O cabeçalho do pré-pedido, sem filtro de período (spec 7.1). Bind: <c>:pNum</c>.</summary>
    public const string Cabecalho = """
        SELECT C.CODPREPEDIDO AS CodPrePedido,
               C.POSICAO      AS Posicao,
               C.CODFORNEC    AS CodFornec,
               F.FORNECEDOR   AS Fornecedor,
               C.CODPLPAG     AS CodPlPag,
               C.DTLANC       AS DtLanc,
               C.OBS1         AS Obs1,
               C.OBS2         AS Obs2,
               C.OBS3         AS Obs3
          FROM TAB_PRE_PEDIDO_CAB C
          LEFT JOIN PCFORNEC F ON F.CODFORNEC = C.CODFORNEC
         WHERE C.CODPREPEDIDO = :pNum
        """;

    /// <summary>
    /// O que impede alterar pelos itens (D18): quantos itens têm algum valor que a web não grava (nulo
    /// conta como zero, e `TIPOCALCST` nulo como 'N' — Review Focus 3) e os produtos repetidos na mesma
    /// filial, como "codprod/codfilial" separados por vírgula. Binds: <c>:pNum1</c>, <c>:pNum2</c>.
    /// </summary>
    public const string ImpedimentosDosItens = """
        SELECT E.COMEXTRAS AS ComExtras,
               R.REPETIDOS AS Repetidos
          FROM (SELECT COUNT(*) AS COMEXTRAS
                  FROM TAB_PRE_PEDIDO_ITEM I
                 WHERE I.CODPREPEDIDO = :pNum1
                   AND (
               NVL(I.BNFDIN, 0) <> 0
                 OR NVL(I.BNFDIN_PERC, 0) <> 0
                 OR NVL(I.BNFMERC, 0) <> 0
                 OR NVL(I.BNFMERC_PERC, 0) <> 0
                 OR NVL(I.VLFRETE, 0) <> 0
                 OR NVL(I.VLSEGURO, 0) <> 0
                 OR NVL(I.VLDESPFIN, 0) <> 0
                 OR NVL(I.VLOUTRASDESP, 0) <> 0
                 OR NVL(I.VLFRETE_NF, 0) <> 0
                 OR NVL(I.VLSEGURO_NF, 0) <> 0
                 OR NVL(I.VLDESPFIN_NF, 0) <> 0
                 OR NVL(I.VLOUTRASDESP_NF, 0) <> 0
                 OR NVL(I.VLST_FORANF, 0) <> 0
                 OR NVL(I.VLPAUTA, 0) <> 0
                     OR NVL(I.TIPOCALCST, 'N') <> 'N')) E,
               (SELECT LISTAGG(X.CODPROD || '/' || TRIM(X.CODFILIAL), ',')
                         WITHIN GROUP (ORDER BY TO_NUMBER(X.CODFILIAL), X.CODPROD) AS REPETIDOS
                  FROM (SELECT I.CODPROD, I.CODFILIAL
                          FROM TAB_PRE_PEDIDO_ITEM I
                         WHERE I.CODPREPEDIDO = :pNum2
                         GROUP BY I.CODPROD, I.CODFILIAL
                        HAVING COUNT(*) > 1) X) R
        """;

    /// <summary>
    /// Cancela o pré-pedido (D2, tracer de 08/12): quem, quando, a posição 'C' e o motivo. Só Liberado ou
    /// Exportado (D3); o `WHERE` repete a conferência que o `FOR UPDATE` já fez. Binds: <c>:pFunc, :pMotivo, :pNum</c>.
    /// </summary>
    public const string CancelarPrePedido = """
        UPDATE TAB_PRE_PEDIDO_CAB
           SET CODFUNCCANCELA = :pFunc, DTCANCELA = SYSDATE, POSICAO = 'C', MOTIVOPOS = :pMotivo
         WHERE CODPREPEDIDO = :pNum
           AND POSICAO IN ('L', 'E')
        """;

    /// <summary>
    /// O pré-pedido alterado vira 'D' (tracer de 08/12, 44599 → 44600), na transação que grava o novo e
    /// só depois da STP (D9). Só o Liberado (D6). Bind: <c>:pNum</c>.
    /// </summary>
    public const string SubstituirPrePedido = """
        UPDATE TAB_PRE_PEDIDO_CAB
           SET POSICAO = 'D'
         WHERE CODPREPEDIDO = :pNum
           AND POSICAO = 'L'
        """;

    /// <summary>As filiais dos itens do pré-pedido (D17). Bind: <c>:pNum</c>.</summary>
    public const string FiliaisDosItens = """
        SELECT DISTINCT TRIM(I.CODFILIAL) AS CodFilial
          FROM TAB_PRE_PEDIDO_ITEM I
         WHERE I.CODPREPEDIDO = :pNum
        """;

    /// <summary>
    /// Os planos por filial dos pré-pedidos de uma página da lista ou do pré-pedido aberto na alteração
    /// (prazo por filial, spec 2026-12-16, 5.3). Só lê. O <c>{0}</c> recebe <c>:num0, :num1…</c>, um bind
    /// por número. Pré-pedido sem linhas (da 9815, ou gravado antes desta etapa) não volta: quem lê usa
    /// o plano do cabeçalho (P5). O plano fora da <c>PCPARCELASC</c> volta com a descrição nula.
    /// </summary>
    public const string PrazosDosPrePedidos = """
        SELECT P.CODPREPEDIDO     AS CodPrePedido,
               TRIM(P.CODFILIAL)  AS CodFilial,
               P.CODPLPAG         AS CodPlPag,
               PL.DESCRICAO       AS Descricao
          FROM TAB_PRE_PEDIDO_PRAZO P, PCPARCELASC PL
         WHERE P.CODPLPAG = PL.CODPARCELA(+)
           AND P.CODPREPEDIDO IN ({0})
         ORDER BY P.CODPREPEDIDO, TO_NUMBER(P.CODFILIAL)
        """;

    /// <summary>Os termos de negociação do pré-pedido (spec 2026-12-29). Só lê. Bind: <c>:pNum</c>.</summary>
    public const string TermosDoPrePedido = """
        SELECT T.NROTERMO         AS NroTermo,
               TRIM(T.CODFILIAL)  AS CodFilial,
               T.DADOS            AS Dados
          FROM TAB_PRE_PEDIDO_TERMO T
         WHERE T.CODPREPEDIDO = :pNum
         ORDER BY T.NROTERMO
        """;

    // ── A impressão do pré-pedido (spec 2026-12-17-simulador-imprimir-pre-pedido). Só leitura: as
    // consultas do tracer da 9815 de 17/12/2026, com junções externas para a folha sair mesmo com um
    // cadastro faltando (Review Focus 2). ──

    /// <summary>
    /// O cabeçalho da folha: o <c>SELECT</c> da <see cref="Lista"/> para um número só, com o comprador,
    /// o plano e o fornecedor em <c>(+)</c>. Bind: <c>:pNum</c>.
    /// </summary>
    public const string ImpressaoCabecalho = """
        SELECT cab.codprepedido  AS CodPrePedido,
               cab.posicao       AS Posicao,
               cab.dtlanc        AS DtLanc,
               forn.codcomprador AS CodComprador,
               com.nome          AS NomeComprador,
               pl.descricao      AS DescricaoDoPlano,
               cab.OBS1          AS Obs1,
               cab.OBS2          AS Obs2,
               cab.OBS3          AS Obs3,
               cab.OBS4          AS Obs4
          FROM tab_pre_pedido_cab cab, pcfornec forn, pcempr com, pcparcelasc pl
         WHERE cab.codfornec      = forn.codfornec (+)
           AND forn.codcomprador  = com.matricula (+)
           AND cab.codplpag       = pl.codparcela (+)
           AND cab.codprepedido   = :pNum
        """;

    /// <summary>
    /// Os itens da folha, a consulta de itens do tracer: o peso bruto e o volume já multiplicados pela
    /// quantidade, a razão social e o CNPJ da filial (<c>FILIAIS</c>) e o fornecedor do produto. A ordem é a
    /// do tracer: fornecedor, filial numérica, descrição. As três últimas colunas não estão no tracer: são
    /// da planilha (spec 2026-12-30-simulador-exportar-excel). A <c>QTUNITCX</c> vem nula quando o cadastro não a
    /// tem, sem virar 1 como na grade; <c>CODFAB</c> e <c>CODAUXILIAR</c> foram conferidas na sp114. Bind: <c>:pNum</c>.
    /// </summary>
    public const string ImpressaoItens = """
        SELECT it.nroitem                         AS NroItem,
               it.codprod                         AS CodProd,
               pr.descricao                       AS Descricao,
               it.codfilial                       AS CodFilial,
               fil.razao                          AS RazaoFilial,
               fil.cnpj                           AS CnpjFilial,
               forn.codfornec                     AS CodFornec,
               forn.fornecedor                    AS Fornecedor,
               it.qtpedida                        AS QtPedida,
               it.prnet                           AS PrNet,
               it.prcompra                        AS PrCompra,
               (it.qtpedida * NVL(pr.pesobruto, 0)) AS PesoBruto,
               (it.qtpedida * NVL(pr.volume, 0))    AS Volume,
               NVL(it.bnfdin, 0)                  AS BnfDin,
               NVL(it.bnfmerc, 0)                 AS BnfMerc,
               it.prfinal                         AS PrFinal,
               pr.qtunitcx                        AS QtUnitCx,
               pr.codfab                          AS CodFab,
               pr.codauxiliar                     AS CodBarras
          FROM tab_pre_pedido_item it, pcprodut pr, pcfornec forn, filiais fil
         WHERE it.codprod     = pr.codprod (+)
           AND it.codfilial   = fil.codfil (+)
           AND pr.codfornec   = forn.codfornec (+)
           AND it.codprepedido = :pNum
         ORDER BY forn.fornecedor, TO_NUMBER(it.codfilial), pr.descricao
        """;

    /// <summary>
    /// Os contatos do quadro "agendamento no departamento de RM", a última consulta do tracer (conferida
    /// com a sp72 bloco 1): Fil = <c>FANTASIA</c>, Contato = <c>NOMEREMETENTE</c>, Email Agendamento =
    /// <c>EMAILREMETENTE</c>, Email XML = <c>EMAIL</c>. Bind: <c>:pNum</c>.
    /// </summary>
    public const string ImpressaoContatos = """
        SELECT DISTINCT fil.codigo         AS CodFilial,
               fil.fantasia                AS Fantasia,
               fil.nomeremetente           AS Contato,
               fil.emailremetente          AS EmailAgendamento,
               fil.email                   AS EmailXml
          FROM pcfilial fil, tab_pre_pedido_item it
         WHERE it.codfilial    = fil.codigo
           AND it.codprepedido = :pNum
         ORDER BY TO_NUMBER(fil.codigo)
        """;
}
