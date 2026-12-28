namespace Epoca.Kpi.Api.Infrastructure.Persistence.Queries;

/// <summary>
/// Consultas do simulador de preço. Somente leitura: tabela do Winthor nunca é escrita.
///
/// <para><b>O SQL é a VERSÃO 3</b> (entregue pelo gestor em 26/11/2026), guardada sem edição em
/// <c>docs/rotinas/simulador-preco/referencia/sql-v3.sql</c> — a v1 e a v2 continuam ao lado.
/// A v3 renomeia a classe de venda para <c>CLASSE_GIRO_EST</c> e traz a classe de comissão
/// (<c>CLASSE_COMISSAO</c>, de <c>P.CLASSE</c>); nenhuma conta mudou. As diferenças entre aquele
/// texto e o daqui estão nas specs (<c>2026-11-23-simulador-sql-v2-design.md</c> e
/// <c>2026-11-26-simulador-sql-v3-classe-de-giro-e-de-comissao-design.md</c>): A1, A2, A4, A6, A8
/// e A9 (o SELECT de fora da v3, com CCLASSTRIB/CST, é feito na ConsultaPaginada), mais o SELECT
/// de fora daqui (A7). A <c>sp5</c> prova que não há outra.</para>
/// </summary>
public static class SimuladorPrecoQueries
{
    /// <summary>
    /// As regiões do comprador, uma por filial: o vínculo da rotina em operação (spec
    /// 2026-11-25-simulador-regiao-pelo-vinculo-do-comprador). Lá, o trecho é este:
    /// <c>RPF.codfilial = EST.CODFILIAL AND TPR.NUMREGIAO = rpf.numregiao AND rpf.matricula = …</c>.
    ///
    /// <para><b>Por que uma consulta à parte, e não um join no SQL v2.</b> Buscando a região
    /// antes, o SQL v2 fica intacto (a sp5 continua IDENTICO), a tela sabe qual região valeu, e
    /// "sem vínculo" vira mensagem em vez de lista vazia. Dá o mesmo resultado do join porque o
    /// SQL v2 filtra uma filial só e há no máximo uma região por matrícula e filial (conferido
    /// pelo Gabriel em 25/11/2026). Se aparecer uma segunda, o serviço recusa em vez de duplicar.</para>
    ///
    /// <para><b>Região nula fica de fora</b>: no join da rotina, ela não casa com PCTABPR
    /// nenhuma, e a filial não traz produto. Aqui, vira "sem vínculo". <c>MARCADO</c> não é
    /// filtrado, como na rotina. A tabela é do EPCTI; o EDI a lê por grant e sinônimo (sp19).</para>
    ///
    /// <para><b>O nome e a situação da região (30/11/2026)</b>, para o comprador escolher outra
    /// região ativa do cadastro dele (spec 2026-11-30-simulador-escolher-regiao). <c>LEFT JOIN</c>:
    /// um vínculo com região sem linha na <c>PCREGIAO</c> continua vindo, com nome e situação
    /// nulos. <b>Não</b> filtra por <c>PCREGIAO.CODFILIAL</c> (não é a filial em que o comprador
    /// usa a região) nem por <c>STATUS</c>: quem decide o que vale é o serviço.</para>
    ///
    /// <para>Um bind: <c>:matricula</c>.</para>
    /// </summary>
    public const string VinculosDeRegiao = """
        SELECT TO_CHAR(V.CODFILIAL) AS CODFILIAL,
               V.NUMREGIAO          AS NUMREGIAO,
               R.REGIAO AS NOMEREGIAO,
               R.STATUS AS STATUSREGIAO
          FROM TAB_REG_PR_FILIAL V
          LEFT JOIN PCREGIAO R ON R.NUMREGIAO = V.NUMREGIAO
         WHERE V.MATRICULA = :matricula
           AND V.NUMREGIAO IS NOT NULL
        """;

    /// <summary>
    /// O município da filial para a calculadora da Receita (D11; spec
    /// 2026-11-27-simulador-calculadora-rtc, seção 1). A <c>PCFILIAL</c> só tem o NOME da cidade e
    /// a UF; a ligação com a <c>PCCIDADE</c> é por nome + UF, a mesma da sp20 (todas as filiais
    /// acharam uma cidade só, menos a 99, sem cidade nem UF). O EDI lê a <c>PCCIDADE</c> pelo
    /// grant da sp20.
    ///
    /// <para>Igual ao da spec, mais o <c>TO_CHAR</c> no código IBGE (vai à calculadora e à chave do
    /// cache como texto, como o <c>CODFILIAL</c> do <see cref="VinculosDeRegiao"/>) e os apelidos
    /// das colunas. Nenhuma ou mais de uma linha: o serviço recusa.</para>
    ///
    /// <para>Um bind: <c>:codFilial</c> (texto, como em todo o Winthor).</para>
    /// </summary>
    public const string MunicipioDaFilial = """
        SELECT TO_CHAR(C.CODIBGE) AS CODIBGE,
               F.UF               AS UF
          FROM PCFILIAL F
          JOIN PCCIDADE C
            ON UPPER(TRIM(C.NOMECIDADE)) = UPPER(TRIM(F.CIDADE))
           AND C.UF = F.UF
         WHERE F.CODIGO = :codFilial
        """;

    /// <summary>
    /// As filiais compradoras do Termo de Negociação (spec 2026-12-03-pre-compra-carrinho-e-termo,
    /// 6.4), da sp36 conferida pelo Gabriel em 03/12/2026. Só leitura.
    ///
    /// <para>Um bind: <c>:filiais</c>, texto com os códigos separados por vírgula ("7,12"), o mesmo
    /// idioma do <c>:fornecedores</c> da <see cref="Consulta"/>. <c>CODIGO</c> é texto na
    /// <c>PCFILIAL</c>; <c>NUMERO</c> é NUMBER, por isso o <c>TO_CHAR</c>. A ordem fica no serviço.</para>
    /// </summary>
    public const string PartesFiliais = """
        SELECT TRIM(F.CODIGO)    AS CODIGO,
               F.RAZAOSOCIAL     AS RAZAOSOCIAL,
               F.CGC             AS CNPJ,
               F.IE              AS IE,
               F.ENDERECO        AS ENDERECO,
               TO_CHAR(F.NUMERO) AS NUMERO,
               F.BAIRRO          AS BAIRRO,
               F.CEP             AS CEP,
               F.CIDADE          AS CIDADE,
               F.UF              AS UF
          FROM PCFILIAL F
         WHERE INSTR(',' || :filiais || ',', ',' || TRIM(F.CODIGO) || ',') > 0
        """;

    /// <summary>
    /// Os fornecedores do Termo de Negociação (sp36, conferida pelo Gabriel em 03/12/2026). Na
    /// <c>PCFORNEC</c> a razão social é <c>FORNECEDOR</c>, a rua é <c>ENDER</c> e a UF é
    /// <c>ESTADO</c>. Um bind: <c>:fornecedores</c>, texto "815,902".
    ///
    /// <para><b>O prazo de pagamento</b> (Gabriel, 04/12/2026; conferido por ele no banco), em
    /// dias separados por "/", nesta ordem:</para>
    /// <list type="number">
    /// <item>O PLANO DE PAGAMENTO do cadastro (<c>PCFORNEC.CODPARCELA</c>): as parcelas da
    /// <c>PCPARCELASI</c> (<c>PRAZO</c>, na ordem de <c>SEQPARCELA</c>). Plano 20 = "28", plano 74 =
    /// "28/35/42", plano 135 = "0/14". É o que a tela de cadastro mostra, e vale mesmo quando o
    /// PRAZO1..6 também está preenchido (escolha do Gabriel).</item>
    /// <item>Plano à vista SEM parcelas (<c>TIPOPARCELA = 'AV'</c>, o 90 "0-A VISTA") = "0".</item>
    /// <item>Sem plano: os dias de <c>PRAZO1</c> a <c>PRAZO6</c> que passam de zero, "30/60/90".</item>
    /// </list>
    /// <para>Nada disso = nulo, e o campo do carrinho fica vazio. O dia 0 o front escreve "À vista".
    /// O usuário da API precisa de SELECT na <c>PCPARCELASC</c> e na <c>PCPARCELASI</c>.</para>
    /// </summary>
    public const string PartesFornecedores = """
        SELECT TO_CHAR(F.CODFORNEC) AS CODIGO,
               F.FORNECEDOR         AS RAZAOSOCIAL,
               F.CGC                AS CNPJ,
               F.IE                 AS IE,
               F.ENDER              AS ENDERECO,
               F.NUMEROEND          AS NUMERO,
               F.BAIRRO             AS BAIRRO,
               F.CEP                AS CEP,
               F.CIDADE             AS CIDADE,
               F.ESTADO             AS UF,
               COALESCE(
                 -- 1º o plano de pagamento do cadastro, parcela por parcela
                 (SELECT LISTAGG(TO_CHAR(I.PRAZO), '/')
                           WITHIN GROUP (ORDER BY I.SEQPARCELA NULLS FIRST, I.PRAZO)
                    FROM PCPARCELASI I
                   WHERE I.CODPARCELA = F.CODPARCELA),
                 -- 2º plano à vista sem parcelas (o 90)
                 (SELECT '0'
                    FROM PCPARCELASC P
                   WHERE P.CODPARCELA = F.CODPARCELA
                     AND P.TIPOPARCELA = 'AV'),
                 -- 3º sem plano: o PRAZO1..PRAZO6
                 RTRIM(
                      CASE WHEN F.PRAZO1 > 0 THEN TO_CHAR(F.PRAZO1) || '/' END
                   || CASE WHEN F.PRAZO2 > 0 THEN TO_CHAR(F.PRAZO2) || '/' END
                   || CASE WHEN F.PRAZO3 > 0 THEN TO_CHAR(F.PRAZO3) || '/' END
                   || CASE WHEN F.PRAZO4 > 0 THEN TO_CHAR(F.PRAZO4) || '/' END
                   || CASE WHEN F.PRAZO5 > 0 THEN TO_CHAR(F.PRAZO5) || '/' END
                   || CASE WHEN F.PRAZO6 > 0 THEN TO_CHAR(F.PRAZO6) || '/' END
                 , '/')
               )                    AS PRAZOPAGAMENTO
          FROM PCFORNEC F
         WHERE INSTR(',' || :fornecedores || ',', ',' || TO_CHAR(F.CODFORNEC) || ',') > 0
        """;

    /// <summary>
    /// Os produtos da filial e da região, com impostos, custo, preço futuro e preço final.
    ///
    /// <para><b>Ordem dos 28 binds</b> — o ODP.NET liga por POSIÇÃO, e cada ocorrência é um
    /// parâmetro (A1): <c>:pCompra1</c> a <c>:pCompra22</c>, <c>:numRegiao</c>,
    /// <c>:fornecedoresNulo</c>, <c>:fornecedores</c>, <c>:matricula1</c>, <c>:matricula2</c> e
    /// <c>:codFilial</c>.</para>
    ///
    /// <para><b>O filtro de fornecedor aceita uma LISTA (A8, 24/11/2026)</b>: texto com os códigos
    /// separados por vírgula, nulo = todos. Ele só escolhe os produtos; nenhuma conta muda.</para>
    ///
    /// <para><b>O SELECT de fora existe por causa do Dapper (A7).</b> Ele ignora maiúsculas, mas
    /// não ignora sublinhado: <c>PERC_BASE_RED_ENT</c> não acha a propriedade
    /// <c>PercBaseRedEnt</c>, e a coluna chegaria zerada SEM ERRO. Renomear aqui deixa o miolo
    /// idêntico à referência. Os códigos passam por <c>TO_CHAR</c> (A6): o tipo deles no banco não
    /// foi conferido, e texto serve aos dois casos.</para>
    ///
    /// <para><b>A matrícula entra no lugar do <c>CODFUNC = 1</c> (A2, decisão D3)</b>: a
    /// liberação de fornecedor e departamento na <c>PCLIB</c> é a de quem está logado.</para>
    /// </summary>
    public const string Consulta = """
        SELECT TO_CHAR(CODFILIAL)              AS CODFILIAL,
               CODPROD                         AS CODPROD,
               DESCRICAO                       AS DESCRICAO,
               TO_CHAR(CLASSE_GIRO_EST)        AS CLASSEVENDA,
               TO_CHAR(CLASSE_COMISSAO)        AS CLASSECOMISSAO,
               TO_CHAR(NCM)                    AS NCM,
               TO_CHAR(CODIGO_TRIBUTACAO)      AS CODIGOTRIBUTACAO,
               DESCRICAO_TRIBUTACAO            AS DESCRICAOTRIBUTACAO,
               TO_CHAR(TIPO_IMPOSTO)           AS TIPOIMPOSTO,
               VLULTPCOMPRA                    AS VLULTPCOMPRA,
               PERCIPI                         AS PERCIPI,
               VLIPI                           AS VLIPI,
               PERCST                          AS PERCST,
               VLST                            AS VLST,
               PERCIVA                         AS PERCIVA,
               PERCALIQINT                     AS PERCALIQINT,
               PERCALIQEXT                     AS PERCALIQEXT,
               PERCICMS_ENT                    AS PERCICMSENT,
               PERC_BASE_RED_ENT               AS PERCBASEREDENT,
               PERCICM_CUSTO                   AS PERCICMCUSTO,
               VLICMS_ENT                      AS VLICMSENT,
               PERPIS_ENT                      AS PERPISENT,
               VLPIS_ENT                       AS VLPISENT,
               PERCOFINS_ENT                   AS PERCOFINSENT,
               VLCOFINS_ENT                    AS VLCOFINSENT,
               PERCFRETEFOB_ENT                AS PERCFRETEFOBENT,
               VLFRETEFOB_ENT                  AS VLFRETEFOBENT,
               CUSTO_ANTES_CBS                 AS CUSTOANTESCBS,
               PERC_CBS                        AS PERCCBS,
               BASE_CBS                        AS BASECBS,
               VLCBS                           AS VLCBS,
               CUSTO_CALC                      AS CUSTOCALC,
               MARGEM                          AS MARGEM,
               PERCICMS_SAID                   AS PERCICMSSAID,
               PERPIS_SAID                     AS PERPISSAID,
               PERCOFINS_SAID                  AS PERCOFINSSAID,
               INDICE                          AS INDICE,
               PR_FUTURO                       AS PRFUTURO,
               PRECOFINAL                      AS PRFINAL
          FROM (
        
        SELECT B.CODFILIAL, B.CODPROD, B.DESCRICAO, B.CLASSEVENDA as CLASSE_GIRO_EST, B.CLASSE AS CLASSE_COMISSAO, B.NCM, B.CODIGO_TRIBUTACAO, B.DESCRICAO_TRIBUTACAO, B.TIPO_IMPOSTO,
               B.VLULTPCOMPRA, B.PERCIPI, B.VLIPI, B.PERCST, B.PERCICMS_ENT, B.PERC_BASE_RED_ENT,
               B.PERCICM_CUSTO, B.VLICMS AS VLICMS_ENT, B.PERPIS AS PERPIS_ENT, B.VLPIS AS VLPIS_ENT,
               B.PERCOFINS AS PERCOFINS_ENT, B.VLCOFINS AS VLCOFINS_ENT, B.PERCFRETEFOB AS PERCFRETEFOB_ENT,
               B.VLFRETEFOB AS VLFRETEFOB_ENT, B.CUSTO_ANTES_CBS, B.PERC_CBS, B.BASE_CBS, B.VLCBS,
               ROUND(NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0),6) AS CUSTO_CALC,
               B.MARGEM, B.PERCICMS_SAID, B.PERPIS AS PERPIS_SAID, B.PERCOFINS AS PERCOFINS_SAID, B.VLST, B.PERCIVA, B.PERCALIQINT, B.PERCALIQEXT,
               ROUND(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                     NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,6) AS INDICE,
               ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                     NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                            NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0),6) AS PR_FUTURO,
               ROUND((NVL(B.CUSTO_ANTES_CBS,0) - NVL(B.VLCBS,0)) /
                     NULLIF(1 - (NVL(B.MARGEM,0) + NVL(B.PERCICMS_SAID,0) + NVL(B.PERPIS,0) +
                            NVL(B.PERCOFINS,0) + NVL(B.PERC_CBS,0)) / 100,0) + NVL(B.VLST,0),6) AS PRECOFINAL
          FROM (SELECT E.CODFILIAL, P.CODPROD, P.DESCRICAO, P.CLASSEVENDA,P.CLASSE /*COMISSÃO*/, P.NBM AS NCM, CBS.CODIGO_TRIBUTACAO,
                       CBS.DESCRICAO_TRIBUTACAO, PF.CHAVENATURAL AS TIPO_IMPOSTO,
                       NVL(:pCompra1,NVL(E.VLULTPCOMPRA,0)) AS VLULTPCOMPRA,
                       CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                            THEN NVL(TE.PERIPI,0) ELSE 0 END AS PERCIPI,
                       ROUND(NVL(:pCompra2,NVL(E.VLULTPCOMPRA,0)) *
                             CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                  THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,6) AS VLIPI,
                       NVL(TE.PERCST,0) AS PERCST,
                       NVL(PF.PERCICMS_ENT,0) AS PERCICMS_ENT,
                       NVL(PF.PERC_BASE_RED,0) AS PERC_BASE_RED_ENT,
                       DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                              NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) AS PERCICM_CUSTO,
                       ROUND(NVL(:pCompra3,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                    NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100,6) AS VLICMS,
                       NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0))) AS PERPIS,
                       ROUND((NVL(:pCompra4,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(:pCompra5,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100,6) AS VLPIS,
                       NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0))) AS PERCOFINS,
                       ROUND((NVL(:pCompra6,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(:pCompra7,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100,6) AS VLCOFINS,
                       DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                              NVL(TE.PERCFRETEFOB,0)) AS PERCFRETEFOB,
                       ROUND(NVL(:pCompra8,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                    NVL(TE.PERCFRETEFOB,0)) / 100,6) AS VLFRETEFOB,
                       NVL(TP.MARGEM,0) AS MARGEM,
                       NVL(PF.PERCICMS_SAID,0) AS PERCICMS_SAID,
                       NVL(TP.VLST,0) AS VLST,
               NVL(E.IVAULTENT,0) AS PERCIVA, NVL(E.ALIQICMS1ULTENT,0) AS PERCALIQINT, NVL(E.ALIQICMS2ULTENT,0) AS PERCALIQEXT,
                       NVL(CBS.PERC_CBS,0) AS PERC_CBS,
                       ROUND(NVL(:pCompra9,NVL(E.VLULTPCOMPRA,0)) -
                             NVL(:pCompra10,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                    NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                             NVL(:pCompra11,NVL(E.VLULTPCOMPRA,0)) *
                             CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                  THEN NVL(TE.PERIPI,0) ELSE 0 END / 100,6) AS BASE_CBS,
                       ROUND((NVL(:pCompra12,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(:pCompra13,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                              NVL(:pCompra14,NVL(E.VLULTPCOMPRA,0)) *
                              CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                   THEN NVL(TE.PERIPI,0) ELSE 0 END / 100) *
                              NVL(CBS.PERC_CBS,0) / 100,6) AS VLCBS,
                       ROUND(NVL(:pCompra15,NVL(E.VLULTPCOMPRA,0)) +
                             NVL(:pCompra16,NVL(E.VLULTPCOMPRA,0)) *
                             CASE WHEN NVL(F.TIPOFORNEC,'I') = 'I' OR NVL(F.EQUIPINDUSTRIA,'N') = 'S'
                                  THEN NVL(TE.PERIPI,0) ELSE 0 END / 100 -
                             NVL(:pCompra17,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                    NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100 -
                             (NVL(:pCompra18,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(:pCompra19,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERPIS,NVL(TE.PERPIS,NVL(P.PERPIS,0)))) / 100 -
                             (NVL(:pCompra20,NVL(E.VLULTPCOMPRA,0)) -
                              NVL(:pCompra21,NVL(E.VLULTPCOMPRA,0)) *
                              DECODE(NVL(PF.PERC_BASE_RED,0),0,NVL(PF.PERCICMS_ENT,0),
                                     NVL(PF.PERCICMS_ENT,0) * NVL(PF.PERC_BASE_RED,0) / 100) / 100) *
                              ABS(NVL(EXP.PERCOFINS,NVL(TE.PERCOFINS,NVL(P.PERCOFINS,0)))) / 100 +
                             NVL(:pCompra22,NVL(E.VLULTPCOMPRA,0)) *
                             DECODE(NVL(F.USAFRETEFOBPORFORNEC,'N'),'S',NVL(FF.PERCFRETEFOB,0),
                                    NVL(TE.PERCFRETEFOB,0)) / 100,6) AS CUSTO_ANTES_CBS
                  FROM PCPRODUT P, PCTABTRIBENT TE, PCFILIAL FIL, PCFORNEC F, PCFORNECFILIAL FF,
                       PCPRODFILIAL PF, PCCONSUM CON, PCEST E, PCPRINCIPATIVO PA, PCSECAO S,
                       PCDEPTO D, PCLINHAPROD LP, PCCATEGORIA CAT, PCEXPISCOFINSITEM EXP,
                       PCREGIAO REG, PCTABPR TP, PCTRIBUT TR,
                       (SELECT T.CODIGO_TRIBUTACAO, T.DESCRICAO_TRIBUTACAO, N.NCM,
                               REGEXP_REPLACE(TO_CHAR(N.NCM),'[^0-9]','') AS NCM_NORMALIZADO,
                               NVL(T.PERC_CBS,0) AS PERC_CBS
                          FROM PCTRIBUTACAO T, PCTRIBUTACAO_FILTRO_NCM N
                         WHERE T.CODIGO_TRIBUTACAO = N.CODIGO_TRIBUTACAO) CBS
                 WHERE P.CODPROD = TE.CODPROD
                   AND P.CODEPTO = S.CODEPTO
                   AND P.CODSEC = S.CODSEC
                   AND P.CODEPTO = D.CODEPTO
                   AND TE.UFDESTINO = FIL.UF
                   AND TE.UFORIGEM = F.ESTADO
                   AND F.CODFORNEC = P.CODFORNEC
                   AND F.CODFORNEC = FF.CODFORNEC
                   AND P.CODPROD = PF.CODPROD
                   AND PF.CODFILIAL = DECODE(NVL(P.CODFILIAL,'99'),'99',FIL.CODIGO,P.CODFILIAL)
                   AND PF.CODFILIAL = FIL.CODIGO
                   AND PF.CODFILIAL = E.CODFILIAL
                   AND PF.CODPROD = E.CODPROD
                   AND PF.CODFILIAL = FF.CODFILIAL
                   AND P.CODPRINCIPATIVO = PA.CODPRINCIPATIVO(+)
                   AND P.CODLINHAPROD = LP.CODLINHA(+)
                   AND P.CODCATEGORIA = CAT.CODCATEGORIA(+)
                   AND P.CODSEC = CAT.CODSEC(+)
                   AND TP.CODST = TR.CODST
                   AND TE.CODEXCECAOPISCOFINS = EXP.CODEXCECAO(+)
                   AND EXP.TIPOMOVIMENTACAO(+) = '1E'
                   AND TE.CODFISCALENT = EXP.CODFISCAL(+)
                   AND F.SUFRAMA = EXP.SUFRAMA(+)
                   AND F.TIPOPESSOA = EXP.TIPOPESSOA(+)
                   AND P.CODPROD = TP.CODPROD
                   AND INSTR(:pares, ',' || TO_CHAR(E.CODFILIAL) || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0
                   AND REG.NUMREGIAO = TP.NUMREGIAO
                   AND NVL(P.PRECIFICESTRANGEIRA,'N') = 'N'
                   AND P.DTEXCLUSAO IS NULL
                   AND (:incluirForaDeLinha = 'S' OR (NVL(PF.FORALINHA,'XX') = 'N' AND NVL(TRIM(P.OBS2),'-') <> 'FL'))
                   AND (:fornecedoresNulo IS NULL OR INSTR(',' || :fornecedores || ',', ',' || TO_CHAR(F.CODFORNEC) || ',') > 0)
                   AND EXISTS (SELECT 1
                                 FROM PCLIB
                                WHERE CODTABELA = TO_CHAR(3)
                                  AND (CODIGON = NVL(P.CODFORNEC,CODIGON) OR CODIGON = 999999)
                                  AND CODFUNC = :matricula1
                                  AND CODIGOA IS NOT NULL)
                   AND EXISTS (SELECT 1
                                 FROM PCLIB
                                WHERE CODTABELA = TO_CHAR(2)
                                  AND (CODIGON = NVL(P.CODEPTO,CODIGON) OR CODIGON = 9999)
                                  AND CODFUNC = :matricula2
                                  AND CODIGOA IS NOT NULL)
                   AND INSTR(:filiais, ',' || TO_CHAR(E.CODFILIAL) || ',') > 0
                   AND REGEXP_REPLACE(TO_CHAR(P.NBM),'[^0-9]','') = CBS.NCM_NORMALIZADO(+)) B
          )
        """;

    /// <summary>
    /// UMA PÁGINA da <see cref="Consulta"/>, com busca, classes e "só simulados" (spec
    /// <c>docs/superpowers/specs/2026-11-24-simulador-paginacao-no-backend-design.md</c>). A
    /// orientação do Dev: o dado fica no back-end, e o navegador recebe só as 100 linhas da
    /// página. Medido na <c>sp14</c>: ~3 s por página, 1,5 s por busca.
    ///
    /// <para><b>O SQL v2 continua intacto</b>: entra inteiro por interpolação, e a <c>sp5</c>
    /// segue conferindo-o. As camadas daqui, de dentro para fora:</para>
    /// <list type="number">
    /// <item><b>A numeração das repetições</b> (<c>OCORRENCIA</c>). Uma mesma chave
    /// (produto + tributação) pode vir mais de uma vez; a tela a chamava de <c>#1</c>, <c>#2</c>
    /// contando na lista inteira, e agora a repetição pode cair noutra página. Por isso numera o
    /// Oracle, ANTES dos filtros: a mesma linha tem a mesma chave com qualquer busca. Dentro da
    /// partição, a numeração ordena por TODAS as colunas (revisão final, 24/11/2026): duas
    /// repetições só trocam de <c>#n</c> se forem idênticas em tudo — e aí a troca não muda
    /// nada na tela nem na simulação guardada.</item>
    /// <item><b>Os filtros</b>: busca (código exato ou trecho da descrição, com <c>ESCAPE</c>
    /// para que <c>%</c> e <c>_</c> digitados sejam texto), classes e códigos. Cada um com um
    /// bind "nulo" na frente: nulo = sem esse filtro. O total (<c>TOTALITENS</c>) é contado
    /// DEPOIS deles, junto com a página, numa ida só.</item>
    /// <item><b>A ordem</b> (Gabriel, 24/11/2026: classe A → B → C) com desempate, e o
    /// <c>OFFSET/FETCH</c>. O Oracle é 19c (CONVENCOES_ORACLE §3).</item>
    /// </list>
    ///
    /// <para><b>Binds</b>, depois dos 28 da <see cref="Consulta"/>, nesta ordem:
    /// <c>:buscaNula</c>, <c>:buscaCodigo</c>, <c>:buscaLike</c>, <c>:classesNula</c>,
    /// <c>:classes</c>, <c>:codigosNulo</c>, <c>:codigos</c>, <c>:inicio</c>, <c>:tamanho</c>. A
    /// <c>sp15</c> confere que o repositório os adiciona nessa ordem.</para>
    ///
    /// <para><b>O fornecedor do produto</b> (spec 2026-11-24-simulador-coluna-codigo-e-fornecedor)
    /// vem por <c>LEFT JOIN</c> FORA da <see cref="Consulta"/>, para o SQL v2 ficar intacto (a sp5
    /// continua IDENTICO). É o mesmo que o SQL v2 usa (<c>F.CODFORNEC = P.CODFORNEC</c>). A ligação
    /// é pela chave, uma linha para uma: não repete produto. Nenhum bind novo.</para>
    ///
    /// <para><b>A classe de tributação e o CST</b> (spec 2026-11-25-simulador-classe-de-tributacao-e-cst)
    /// vêm do mesmo jeito: <c>LEFT JOIN PCTRIBUTACAO</c> pelo <c>CODIGO_TRIBUTACAO</c> que o SQL v2
    /// já devolve. LEFT porque o SQL v2 liga a tributação com <c>(+)</c>: produto sem tributação
    /// para o NCM vem com código nulo e tem de continuar na lista. <c>CODIGO_TRIBUTACAO</c> é único
    /// na tabela (conferido pelo Gabriel em 25/11/2026), então não repete linha. Alias <c>TR2</c>
    /// porque <c>TR</c> já é a <c>PCTRIBUT</c> dentro do SQL v2. <c>TO_CHAR</c> pela A6.</para>
    ///
    /// <para><b>O fornecedor principal</b> (<c>FO.CODFORNECPRINC</c>, spec 2026-12-01-simulador-
    /// totais-da-negociacao; Gabriel, 01/12/2026) vem do mesmo <c>LEFT JOIN PCFORNEC FO</c>, como
    /// a <c>SIMPLESNACIONAL</c>: fora da <see cref="Consulta"/> e fora do <c>ROW_NUMBER</c>. É a
    /// família de fornecedor dos totais da negociação. Nenhum bind novo.</para>
    ///
    /// <para><b>O estoque</b> (Gabriel, 01/12/2026: "precisamos adicionar a coluna do produto
    /// quantidade em estoque") vem por <c>LEFT JOIN PCEST ES</c>, também fora da
    /// <see cref="Consulta"/> e fora do <c>ROW_NUMBER</c>: a sp5 continua IDENTICO. A ligação é a
    /// mesma do SQL v3 (<c>PF.CODFILIAL = E.CODFILIAL AND PF.CODPROD = E.CODPROD</c>): produto +
    /// filial, sem <c>TO_CHAR</c> na coluna da <c>PCEST</c>. (Desde 01/12/2026 a filial da
    /// <see cref="Consulta"/> é testada por <c>INSTR(:filiais, …)</c> — A11, várias filiais —, sem o
    /// índice de filial; a sp26 mediu o tempo e ficou igual.) A <c>PCEST</c> tem UMA linha por
    /// <c>CODPROD</c> + <c>CODFILIAL</c>, então o join não repete linha (a conferir pelo Gabriel na
    /// base; a query vai no relatório de 01/12/2026). Sem linha na <c>PCEST</c>, as quatro colunas
    /// vêm nulas — o <c>CASE</c> impede o disponível de virar zero. Na prática o SQL v3 já exige a
    /// linha (join interno com <c>PCEST E</c>); o LEFT é por segurança. Nenhum bind novo.
    /// De 02/12 a 17/12/2026 a mesma junção trazia as VENDAS dos meses (PCEST.QTVENDMESn).</para>
    /// <para><b>As vendas dos meses e os dias úteis</b> (spec 2026-12-17-simulador-giro-e-cobertura;
    /// Gabriel, 17/12/2026) saíram do <c>PCEST</c>, que erra o mês quando a virada do Winthor atrasa
    /// (sp74: setembro −25% no 65118/7) e não desconta a devolução. Agora vêm do data mart da 9815
    /// (<c>TAB_GER_DM_FAT_PROD</c>): venda líquida (<c>QDE − QDE_DEV</c>, <c>CONDVENDA IN
    /// (1,3,5,6,8)</c>), pela data da nota, sem o filtro de comprador (D6). <c>QTVENDMES</c> = mês
    /// atual ATÉ ONTEM (o data mart é carregado de noite); <c>QTVENDMES1..3</c> = os três meses
    /// fechados anteriores, pelo calendário. Nunca nulos. Os dias úteis do mês da filial
    /// (<c>NVL(DIAVENDAS, DIAFINANCEIRO) = 'S'</c>, como a 9815) vêm da <c>PCDIASUTEIS</c>: os já
    /// passados (até ontem) e os do mês inteiro, para o ritmo. Os dois <c>OUTER APPLY</c> ficam POR
    /// FORA do <c>G</c>, depois do recorte da página: a soma é só das linhas que a tela mostra. O
    /// <c>CODFILIAL</c> é <c>VARCHAR2</c> nas duas tabelas e na grade (sp75): comparação direta, que
    /// usa o índice por <c>CODPROD</c> do data mart e a PK (CODFILIAL, DATA) da <c>PCDIASUTEIS</c>.
    /// Nenhum bind novo.</para>
    /// <para><b>Fora de linha</b> (spec 2026-12-02-simulador-fora-de-linha; Gabriel, 02/12/2026): a
    /// REGRA de quem aparece é uma linha só, na <see cref="Consulta"/> (A12, bind
    /// <c>:incluirForaDeLinha</c>, olhando a filial e o <c>OBS2 = 'FL'</c>). Aqui só se MOSTRA:
    /// <c>FORALINHA</c> ('S'/'N') e <c>MOTIVOFORALINHA</c>, pelo <c>OBS2</c> do <c>PP</c> e por um
    /// <c>LEFT JOIN PCPRODFILIAL PF2</c> pela chave (uma linha por produto e filial — conferido pelo
    /// Gabriel em 02/12/2026). Fora do <c>ROW_NUMBER</c>.</para>
    /// <para><b>O giro diário</b> (spec 2026-12-18-simulador-giro-diario; Gabriel, 18/12/2026): o
    /// <c>OUTER APPLY</c> dos dias úteis abre para os 4 meses (do 1º dia de 3 meses atrás ao fim do mês)
    /// e conta também <c>DIASUTEISGIRO</c>, os dias úteis até HOJE, inclusive — o denominador do
    /// <c>GiroDia</c> da 9815. As duas contagens do mês atual não mudam (agora com <c>CASE</c>). A conta do
    /// GDia é feita na tela. Nenhum bind novo.</para>
    /// <para><b>O custo médio</b> (spec 2026-12-18-simulador-custo-medio; Gabriel, 18/12/2026): duas
    /// fontes, e a tela mostra a da flag. <c>CUSTOMEDIOWINTHOR</c> é o <c>PCEST.CUSTOFIN</c> da filial
    /// (o da 9815), pela mesma junção do estoque — nulo sem linha na <c>PCEST</c>. As 3 entradas vêm de
    /// um <c>OUTER APPLY</c> no <c>PCMOV</c>, por fora do <c>G</c> (só as linhas da página), que só lê
    /// a tabela com <c>:tresEntradas = 'S'</c>: a média ponderada pela quantidade das 3 últimas notas de
    /// compra (<c>CODOPER = 'E'</c>, não canceladas) do produto na filial, do <c>CUSTOULTENTFIN</c> — o
    /// custo financeiro de cada nota. O <c>PCMOV.CUSTOFIN</c> NÃO serve: é o custo médio do estoque
    /// depois da entrada (sp81, bloco 6). Índice <c>IDX_PCMOV_99</c>; 0,24 s por página (sp81, bloco 5).
    /// Um bind novo, <c>:tresEntradas</c>, entre <c>:codigos</c> e <c>:primeiro</c>. A média sai com
    /// <c>ROUND(…, 6)</c> (as casas do <c>CUSTOULTENTFIN</c>): a divisão dá dízima de até 38 dígitos, e o
    /// <c>decimal</c> do .NET guarda ~28 — sem o ROUND o ODP.NET estoura ao ler a linha (18/12/2026).</para>
    /// <para><b>As unidades por caixa</b> (Gabriel, 23/12/2026): <c>PP.QTUNITCX</c>, do cadastro do produto,
    /// pela junção que já trazia o fornecedor. Vazio conta 1, como a 9815 e o Relatório Pré-Compra
    /// (<c>RelatorioPreCompraQueries.Extras</c>): a grade e o papel mostram o mesmo número. Fora do
    /// <c>ROW_NUMBER</c>. Nenhum bind novo.</para>
    /// <para><b>O palete</b> (Gabriel, 28/12/2026): <c>QTTOTPAL</c>, <c>LASTROPAL</c> e <c>ALTURAPAL</c> da
    /// <c>PCPRODFILIAL</c> da filial da linha, pela junção <c>PF2</c> que já trazia o fora de linha — a fonte da 9815
    /// e do Relatório Pré-Compra. Sem <c>NVL</c>, como nos dois: vazio no cadastro é "não há". Mudam por filial.
    /// Fora do <c>ROW_NUMBER</c>. Nenhum bind novo.</para>
    /// <para><b>O preço revista e o preço oferta</b> (Gabriel, 23/12/2026): o <c>PCTABPR.PRECOREVISTA</c> e o
    /// <c>PCPRECOPROM.PRECOFIXO</c>, na região escolhida para a filial da linha; sem valor, zero. Dois
    /// <c>OUTER APPLY</c> por fora do <c>G</c>: só as linhas da página leem a <c>PCPRECOPROM</c> (26 milhões de
    /// linhas; índice CODPROD + NUMREGIAO + vigência, sp98). A oferta segue a regra do analista:
    /// <c>TRUNC(SYSDATE)</c> entre o início e o fim — o último dia conta, e na 9815, com <c>SYSDATE</c>, não —
    /// e, com mais de uma, o MAIOR preço. São agregações sem <c>GROUP BY</c>: sempre uma linha, e a grade não
    /// repete o produto. O <c>ROUND(…, 6)</c> é pelo mesmo motivo do custo médio: há preço com dízima. Um
    /// bind novo, <c>:paresPreco</c> (o mesmo texto do <c>:pares</c>), entre <c>:tresEntradas</c> e
    /// <c>:primeiro</c>.</para>
    /// <para><b>O próximo vencimento NÃO entra aqui</b> (28/12/2026): vem de <see cref="ProximosVencimentos"/>, à
    /// parte, porque a view dele lê outro banco e pode falhar.</para>
    /// </summary>
    public const string ConsultaPaginada = $$"""
        SELECT G.*,
               NVL(V.QTVENDMES,0) AS QTVENDMES,
               NVL(V.QTVENDMES1,0) AS QTVENDMES1,
               NVL(V.QTVENDMES2,0) AS QTVENDMES2,
               NVL(V.QTVENDMES3,0) AS QTVENDMES3,
               D.DIASUTEISPASSADOS AS DIASUTEISPASSADOS,
               D.DIASUTEISMES AS DIASUTEISMES,
               D.DIASUTEISGIRO AS DIASUTEISGIRO,
               CM.CUSTOMEDIOTRESENTRADAS AS CUSTOMEDIOTRESENTRADAS,
               CM.ENTRADASCUSTOMEDIO AS ENTRADASCUSTOMEDIO,
               NVL(TP2.PRECOREVISTA,0) AS PRECOREVISTA,
               NVL(OFE.PRECOOFERTA,0) AS PRECOOFERTA
          FROM (SELECT F.*,
                       DENSE_RANK() OVER (ORDER BY F.CLASSEVENDA NULLS LAST, F.DESCRICAO, F.CODPROD) AS RANKPRODUTO,
                       COUNT(DISTINCT F.CODPROD) OVER () AS TOTALPRODUTOS
          FROM (SELECT N.*, COUNT(*) OVER () AS TOTALLINHAS
                  FROM (SELECT C.*,
                               PP.CODFORNEC AS CODFORNEC,
                               FO.FORNECEDOR AS FORNECEDOR,
                               FO.SIMPLESNACIONAL AS SIMPLESNACIONAL,
                               FO.CODFORNECPRINC AS CODFORNECPRINC,
                               NVL(PP.QTUNITCX,1) AS QTUNITCX,
                               PF2.QTTOTPAL AS QTTOTPAL,
                               PF2.LASTROPAL AS LASTROPAL,
                               PF2.ALTURAPAL AS ALTURAPAL,
                               TO_CHAR(TR2.CCLASSTRIB) AS CCLASSTRIB,
                               TO_CHAR(TR2.CST) AS CST,
                               ES.QTESTGER AS QTESTGER,
                               ES.QTRESERV AS QTRESERV,
                               ES.QTBLOQUEADA AS QTBLOQUEADA,
                               CASE WHEN ES.CODPROD IS NULL THEN NULL
                                    ELSE NVL(ES.QTESTGER,0) - NVL(ES.QTRESERV,0) - NVL(ES.QTBLOQUEADA,0)
                               END AS ESTOQUEDISPONIVEL,
                               CASE WHEN ES.CODPROD IS NULL THEN NULL ELSE NVL(ES.CUSTOFIN,0) END AS CUSTOMEDIOWINTHOR,
                               CASE WHEN TRIM(PP.OBS2) = 'FL' OR NVL(PF2.FORALINHA,'XX') <> 'N' THEN 'S' ELSE 'N'
                               END AS FORALINHA,
                               CASE WHEN TRIM(PP.OBS2) = 'FL' AND NVL(PF2.FORALINHA,'XX') <> 'N' THEN 'CADASTRO E FILIAL'
                                    WHEN TRIM(PP.OBS2) = 'FL' THEN 'CADASTRO'
                                    WHEN NVL(PF2.FORALINHA,'XX') <> 'N' THEN 'FILIAL'
                               END AS MOTIVOFORALINHA,
                               ROW_NUMBER() OVER (PARTITION BY C.CODFILIAL, C.CODPROD, C.CODIGOTRIBUTACAO
                                                  ORDER BY C.DESCRICAO, C.CODFILIAL, C.CLASSEVENDA, C.CLASSECOMISSAO, C.NCM,
                                                           C.DESCRICAOTRIBUTACAO, C.TIPOIMPOSTO, C.VLULTPCOMPRA,
                                                           C.PERCIPI, C.VLIPI, C.PERCST, C.VLST, C.PERCIVA, C.PERCALIQINT, C.PERCALIQEXT, C.PERCICMSENT,
                                                           C.PERCBASEREDENT, C.PERCICMCUSTO, C.VLICMSENT,
                                                           C.PERPISENT, C.VLPISENT, C.PERCOFINSENT, C.VLCOFINSENT,
                                                           C.PERCFRETEFOBENT, C.VLFRETEFOBENT, C.CUSTOANTESCBS,
                                                           C.PERCCBS, C.BASECBS, C.VLCBS, C.CUSTOCALC, C.MARGEM,
                                                           C.PERCICMSSAID, C.PERPISSAID, C.PERCOFINSSAID,
                                                           C.INDICE, C.PRFUTURO, C.PRFINAL) AS OCORRENCIA
                          FROM ({{Consulta}}) C
                          LEFT JOIN PCPRODUT PP ON PP.CODPROD = C.CODPROD
                          LEFT JOIN PCFORNEC FO ON FO.CODFORNEC = PP.CODFORNEC
                          LEFT JOIN PCEST ES ON ES.CODPROD = C.CODPROD AND ES.CODFILIAL = C.CODFILIAL
                          LEFT JOIN PCPRODFILIAL PF2 ON PF2.CODPROD = C.CODPROD AND PF2.CODFILIAL = C.CODFILIAL
                          LEFT JOIN PCTRIBUTACAO TR2 ON TO_CHAR(TR2.CODIGO_TRIBUTACAO) = C.CODIGOTRIBUTACAO) N
                 WHERE (:buscaNula IS NULL
                        OR TO_CHAR(N.CODPROD) = :buscaCodigo
                        OR UPPER(N.DESCRICAO) LIKE :buscaLike ESCAPE '\')
                   AND (:classesNula IS NULL
                        OR INSTR(',' || :classes || ',', ',' || N.CLASSEVENDA || ',') > 0)
                   AND (:codigosNulo IS NULL
                        OR INSTR(',' || :codigos || ',', ',' || TO_CHAR(N.CODPROD) || ',') > 0)) F) G
         OUTER APPLY (SELECT SUM(CASE WHEN DM.DATA >= TRUNC(SYSDATE,'MM')
                                      THEN DM.QDE - NVL(DM.QDE_DEV,0) END) AS QTVENDMES,
                             SUM(CASE WHEN DM.DATA < TRUNC(SYSDATE,'MM')
                                       AND DM.DATA >= ADD_MONTHS(TRUNC(SYSDATE,'MM'), -1)
                                      THEN DM.QDE - NVL(DM.QDE_DEV,0) END) AS QTVENDMES1,
                             SUM(CASE WHEN DM.DATA < ADD_MONTHS(TRUNC(SYSDATE,'MM'), -1)
                                       AND DM.DATA >= ADD_MONTHS(TRUNC(SYSDATE,'MM'), -2)
                                      THEN DM.QDE - NVL(DM.QDE_DEV,0) END) AS QTVENDMES2,
                             SUM(CASE WHEN DM.DATA < ADD_MONTHS(TRUNC(SYSDATE,'MM'), -2)
                                      THEN DM.QDE - NVL(DM.QDE_DEV,0) END) AS QTVENDMES3
                        FROM TAB_GER_DM_FAT_PROD DM
                       WHERE DM.CODPROD = G.CODPROD AND DM.CODFILIAL = G.CODFILIAL
                         AND DM.CONDVENDA IN (1,3,5,6,8)
                         AND DM.DATA >= ADD_MONTHS(TRUNC(SYSDATE,'MM'), -3)
                         AND DM.DATA < TRUNC(SYSDATE)) V
         OUTER APPLY (SELECT COUNT(CASE WHEN DU.DATA >= TRUNC(SYSDATE,'MM') AND DU.DATA < TRUNC(SYSDATE) THEN 1 END) AS DIASUTEISPASSADOS,
                             COUNT(CASE WHEN DU.DATA >= TRUNC(SYSDATE,'MM') THEN 1 END) AS DIASUTEISMES,
                             COUNT(CASE WHEN DU.DATA <= TRUNC(SYSDATE) THEN 1 END) AS DIASUTEISGIRO
                        FROM PCDIASUTEIS DU
                       WHERE DU.CODFILIAL = G.CODFILIAL
                         AND NVL(DU.DIAVENDAS, DU.DIAFINANCEIRO) = 'S'
                         AND DU.DATA >= ADD_MONTHS(TRUNC(SYSDATE,'MM'), -3)
                         AND DU.DATA < ADD_MONTHS(TRUNC(SYSDATE,'MM'), 1)) D
         OUTER APPLY (SELECT ROUND(SUM(U.QT * U.CUSTOULTENTFIN) / NULLIF(SUM(CASE WHEN U.CUSTOULTENTFIN IS NOT NULL THEN U.QT END),0), 6) AS CUSTOMEDIOTRESENTRADAS,
                             COUNT(U.CUSTOULTENTFIN) AS ENTRADASCUSTOMEDIO
                        FROM (SELECT M.QT, M.CUSTOULTENTFIN
                                FROM PCMOV M
                               WHERE :tresEntradas = 'S'
                                 AND M.CODPROD = G.CODPROD AND M.CODFILIAL = G.CODFILIAL
                                 AND M.CODOPER = 'E'
                                 AND M.DTCANCEL IS NULL
                               ORDER BY M.DTMOV DESC, M.NUMTRANSENT DESC
                               FETCH FIRST 3 ROWS ONLY) U) CM
         OUTER APPLY (SELECT MAX(TP.NUMREGIAO) AS NUMREGIAO,
                             ROUND(MAX(TP.PRECOREVISTA), 6) AS PRECOREVISTA
                        FROM PCTABPR TP
                       WHERE TP.CODPROD = G.CODPROD
                         AND INSTR(:paresPreco, ',' || G.CODFILIAL || ':' || TO_CHAR(TP.NUMREGIAO) || ',') > 0) TP2
         OUTER APPLY (SELECT ROUND(MAX(O.PRECOFIXO), 6) AS PRECOOFERTA
                        FROM PCPRECOPROM O
                       WHERE O.CODPROD = G.CODPROD
                         AND O.NUMREGIAO = TP2.NUMREGIAO
                         AND O.CODFILIAL = G.CODFILIAL
                         AND TRUNC(SYSDATE) BETWEEN O.DTINICIOVIGENCIA AND O.DTFIMVIGENCIA) OFE
         WHERE G.RANKPRODUTO BETWEEN :primeiro AND :ultimo
         ORDER BY G.CLASSEVENDA NULLS LAST, G.DESCRICAO, G.CODPROD, TO_NUMBER(G.CODFILIAL), G.CODIGOTRIBUTACAO NULLS LAST, G.OCORRENCIA
        """;

    /// <summary>
    /// O próximo vencimento dos produtos da página (spec 2026-12-28-simulador-proximo-vencimento; Gabriel,
    /// 28/12/2026): a menor <c>DTVAL</c> da <c>VW_DTVALIDADE_HARPIA</c> com <c>QTEST &gt; 0</c>, por filial e
    /// produto — o "Prox Vencimento" da 9815.
    ///
    /// <para><b>À PARTE da <see cref="ConsultaPaginada"/>, de propósito.</b> A view lê outro banco, por database link.
    /// Na homologação esse link não existe: com a view dentro da consulta da grade, o ORA-02019 derrubou a grade
    /// inteira (28/12/2026). Aqui, a falha custa só a coluna (o serviço a registra e segue).</para>
    ///
    /// <para>O <c>CODPROD</c> da view é texto: vira número, como na 9815, e um código inválido vira nulo em vez de
    /// derrubar a busca. Ordem dos binds: <c>:filiais</c> (<c>",7,24,"</c>) e <c>:produtos</c>
    /// (<c>",123,456,"</c>).</para>
    /// </summary>
    public const string ProximosVencimentos = """
        SELECT X.CODFILIAL AS CODFILIAL, X.CODPROD AS CODPROD, MIN(X.DTVAL) AS PROXVENCIMENTO
          FROM (SELECT H.CODFILIAL,
                       TO_NUMBER(H.CODPROD DEFAULT NULL ON CONVERSION ERROR) AS CODPROD,
                       H.DTVAL
                  FROM VW_DTVALIDADE_HARPIA H
                 WHERE H.QTEST > 0
                   AND INSTR(:filiais, ',' || H.CODFILIAL || ',') > 0) X
         WHERE INSTR(:produtos, ',' || TO_CHAR(X.CODPROD) || ',') > 0
         GROUP BY X.CODFILIAL, X.CODPROD
        """;
}
