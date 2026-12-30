-- ============================================================================
-- sp117 — fazer UMA oferta valer hoje na homologação, para vê-la na grade (30/12/2026)
--
-- Pedido do Gabriel, 30/12/2026: testar o Preço oferta. A homologação é uma cópia de outubro: nenhuma oferta vale
-- hoje, e a coluna sai zero em tudo. Aqui, uma oferta vencida ganha um fim novo, e a grade tem de mostrar o preço dela.
--
-- *** SÓ NA HOMOLOGAÇÃO NOVA, a que a API usa. *** É um UPDATE à mão, de teste, numa tabela do WinThor: quem roda é o
-- Gabriel. A API não ganha escrita nenhuma na PCPRECOPROM, e a regra do AGENTS.md continua valendo.
--
-- O QUE MUDA: uma coluna (DTFIMVIGENCIA) de uma linha (a chave CODPRECOPROM). O preço e o início ficam como estão.
--   O fim novo é amanhã: se a volta for esquecida, a oferta vence sozinha.
-- A TRAVA: os dois UPDATE conferem o nome do serviço no WHERE. Em outra base, "0 linhas atualizadas" e nada muda.
--
-- PASSO A PASSO (como EPCTI; se der ORA-01031, com o usuário dono das tabelas):
--   1. Rode a consulta abaixo. A linha 1 tem de dizer S. Se disser N, PARE: é outra base.
--   2. GUARDE O RESULTADO ANTES DE SEGUIR: a linha 6 é o comando que desfaz o teste, com a data de hoje no cadastro.
--   3. Copie e rode o comando da linha 5. Tem de dizer "1 linha atualizada". Então: COMMIT;
--      Sem o COMMIT, a API não enxerga: ela está em outra sessão.
--   4. Na grade (filial 7, fornecedor 1), consulte de novo e compare o Preço oferta com a linha 3.
--   5. Para desfazer: rode o comando da linha 6 ("1 linha atualizada") e COMMIT;
--
-- Se só a linha 1 aparecer, nenhum destes produtos tem oferta vencida na região 1 da F7: cole o resultado, e troco a lista.
-- Não devolve nome de serviço, servidor nem usuário.
--
-- RESULTADO:
--   30/12/2026, consulta, na homologação nova: linha 1 = S. Escolhida: 65118 na F7, região 1, oferta 19220036, preço
--     9,51005, vigência de 19/10/2026 a 31/10/2026.
--   Antes do UPDATE, a grade mostra Preço oferta 0,0000 no 65118 e nenhuma oferta nos 103 produtos da página.
--   Depois do UPDATE (rodado pelo Gabriel), conferido na tela: Preço oferta 9,5101 no 65118 (a API manda 9,51005), uma
--     linha só, e zero nos outros 102 produtos da página. No Relatório Pré-Compra, P.Oferta 9,51 no 65118 e "–" nas outras
--     252 linhas.
--   A VOLTA (linha 6): FALTA RODAR.
-- ============================================================================
WITH CANDIDATAS AS (
    -- Dez produtos da primeira página da grade (fornecedor 1, F7), na região do vínculo do Gabriel. O 65118 vem primeiro.
    -- Só oferta para todos (sem cliente, supervisor nem ramo), já vencida, de produto sem nenhuma outra valendo hoje:
    -- assim o preço que aparecer na grade só pode ser o dela.
    SELECT O.CODPRECOPROM, O.CODPROD, P.DESCRICAO, O.PRECOFIXO, O.DTINICIOVIGENCIA, O.DTFIMVIGENCIA,
           ROW_NUMBER() OVER (ORDER BY CASE WHEN O.CODPROD = 65118 THEN 0 ELSE 1 END,
                                       O.DTFIMVIGENCIA DESC, O.CODPRECOPROM DESC) AS ORDEM
      FROM PCPRECOPROM O
     INNER JOIN PCPRODUT P ON P.CODPROD = O.CODPROD
     WHERE O.CODPROD IN (65118, 65121, 65122, 65123, 65124, 65126, 65130, 48556, 48302, 48303)
       AND O.NUMREGIAO = 1
       AND O.CODFILIAL = '7'
       AND O.DTINICIOVIGENCIA <= TRUNC(SYSDATE)
       AND O.DTFIMVIGENCIA < TRUNC(SYSDATE)
       AND O.PRECOFIXO > 0
       AND O.CODCLI IS NULL
       AND O.CODSUPERVISOR IS NULL
       AND O.CODATIV IS NULL
       AND NOT EXISTS (SELECT 1
                         FROM PCPRECOPROM V
                        WHERE V.CODPROD = O.CODPROD
                          AND V.NUMREGIAO = O.NUMREGIAO
                          AND V.CODFILIAL = O.CODFILIAL
                          AND TRUNC(SYSDATE) BETWEEN V.DTINICIOVIGENCIA AND V.DTFIMVIGENCIA)
),
ESCOLHIDA AS (
    SELECT C.CODPRECOPROM, C.CODPROD, C.DESCRICAO, C.PRECOFIXO, C.DTINICIOVIGENCIA, C.DTFIMVIGENCIA,
           'TO_DATE(''' || TO_CHAR(C.DTFIMVIGENCIA, 'DD/MM/YYYY HH24:MI:SS') || ''', ''DD/MM/YYYY HH24:MI:SS'')' AS FIM_DE_HOJE,
           ' AND SUBSTR(UPPER(SYS_CONTEXT(''USERENV'', ''SERVICE_NAME'')), 1, 10) = ''EPOCAP_HML''' || CHR(59) AS TRAVA
      FROM CANDIDATAS C
     WHERE C.ORDEM = 1
)
SELECT 1 AS LINHA, 'E a homologacao nova?' AS O_QUE,
       CASE WHEN SUBSTR(UPPER(SYS_CONTEXT('USERENV', 'SERVICE_NAME')), 1, 10) = 'EPOCAP_HML' THEN 'S' ELSE 'N' END AS TEXTO
  FROM DUAL
UNION ALL
SELECT 2, 'Produto', E.CODPROD || ' ' || E.DESCRICAO
  FROM ESCOLHIDA E
UNION ALL
SELECT 3, 'Preco oferta que a grade deve mostrar', TO_CHAR(ROUND(E.PRECOFIXO, 6), 'FM999G990D000000', 'NLS_NUMERIC_CHARACTERS='',.''')
  FROM ESCOLHIDA E
UNION ALL
SELECT 4, 'Vigencia no cadastro', TO_CHAR(E.DTINICIOVIGENCIA, 'DD/MM/YYYY') || ' a ' || TO_CHAR(E.DTFIMVIGENCIA, 'DD/MM/YYYY')
  FROM ESCOLHIDA E
UNION ALL
SELECT 5, 'LIGAR a oferta (vale hoje e amanha)',
       'UPDATE PCPRECOPROM SET DTFIMVIGENCIA = TRUNC(SYSDATE) + 1 WHERE CODPRECOPROM = ' || E.CODPRECOPROM
       || ' AND DTFIMVIGENCIA = ' || E.FIM_DE_HOJE || E.TRAVA
  FROM ESCOLHIDA E
UNION ALL
SELECT 6, 'VOLTAR ao que era',
       'UPDATE PCPRECOPROM SET DTFIMVIGENCIA = ' || E.FIM_DE_HOJE || ' WHERE CODPRECOPROM = ' || E.CODPRECOPROM || E.TRAVA
  FROM ESCOLHIDA E
 ORDER BY 1;
