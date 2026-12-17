-- sp72 — Impressão do pré-pedido (spec 2026-12-17-simulador-imprimir-pre-pedido)
-- Só leitura. Cada bloco devolve UMA célula JSON. Rodar no SQL Developer e colar o resultado.
--
-- RESULTADOS (17/12/2026, Gabriel): bloco 1 bate com a foto da 9815 do 44272 — filial 7 (EPOCA-MG)
-- com os três campos; filial 12 (EPOCA-ES) com emailremetente nulo. Mapeamento confirmado:
-- Contato = NOMEREMETENTE, Email Agendamento = EMAILREMETENTE, Email XML = EMAIL, Fil = FANTASIA.
-- O NOMEREMETENTE da 7 vem com dois espaços ("Adalto  - ..."): o HTML junta, como a 9815 mostra.
-- Bloco 2 (17/12/2026, Gabriel): os preços estão gravados com 6 casas exatas. O 65118 da filial 7 é
-- 7,2198390000, e a folha mostra 7,219839. O 7,219838 era um erro meu ao copiar a foto para o plano:
-- a 9815 não corta a 6ª casa, e a folha da web mostra o valor gravado. Os demais preços batem com a folha.

-- Bloco 1 — os contatos do quadro "agendamento no departamento de RM", do pré-pedido 44272.
-- Conferir contra a foto da 9815: EPOCA-MG = "Adalto - (31) 99790-1346",
-- "agendamento.alfalog@galfa.com.br" e "CONTABIL@EPOCA-DISTRIBUICAO.COM.BR";
-- EPOCA-ES = "Geraldo - (27) 3089-8000", sem e-mail de agendamento.
-- É a mesma consulta do tracer da 9815, só embrulhada em JSON.
SELECT JSON_OBJECT(
         'contatos' VALUE (
           SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                      'codigo'          VALUE f.codigo,
                      'fantasia'        VALUE f.fantasia,
                      'nomeremetente'   VALUE f.nomeremetente,
                      'emailremetente'  VALUE f.emailremetente,
                      'email'           VALUE f.email
                      NULL ON NULL)
                    ORDER BY TO_NUMBER(f.codigo)
                    RETURNING CLOB)
             FROM pcfilial f
            WHERE f.codigo IN (SELECT DISTINCT it.codfilial
                                 FROM tab_pre_pedido_item it
                                WHERE it.codprepedido = 44272)
         )
         RETURNING CLOB) AS resultado
  FROM dual;

-- ── Bloco 2: os preços do 44272 com todas as casas (17/12/2026) ──
-- Na tela, a folha mostra 7,219839 no 65118 da filial 7, e a foto da 9815 mostra 7,219838. A dúvida é
-- se a 9815 trunca a 6ª casa ou se o valor gravado tem mais casas. TO_CHAR com 10 casas mostra o valor
-- exato que está na tabela.
SELECT JSON_OBJECT(
         'itens' VALUE (
           SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                      'filial'   VALUE TRIM(it.codfilial),
                      'codprod'  VALUE it.codprod,
                      'prnet'    VALUE TO_CHAR(it.prnet,    'FM9999990.0000000000'),
                      'prcompra' VALUE TO_CHAR(it.prcompra, 'FM9999990.0000000000'),
                      'prfinal'  VALUE TO_CHAR(it.prfinal,  'FM9999990.0000000000')
                      NULL ON NULL)
                    ORDER BY TO_NUMBER(it.codfilial), it.codprod
                    RETURNING CLOB)
             FROM tab_pre_pedido_item it
            WHERE it.codprepedido = 44272
         )
         RETURNING CLOB) AS resultado
  FROM dual;
