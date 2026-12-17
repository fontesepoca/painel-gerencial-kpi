-- sp72 — Impressão do pré-pedido (spec 2026-12-17-simulador-imprimir-pre-pedido)
-- Só leitura. Cada bloco devolve UMA célula JSON. Rodar no SQL Developer e colar o resultado.
--
-- RESULTADOS (17/12/2026, Gabriel): bloco 1 bate com a foto da 9815 do 44272 — filial 7 (EPOCA-MG)
-- com os três campos; filial 12 (EPOCA-ES) com emailremetente nulo. Mapeamento confirmado:
-- Contato = NOMEREMETENTE, Email Agendamento = EMAILREMETENTE, Email XML = EMAIL, Fil = FANTASIA.
-- O NOMEREMETENTE da 7 vem com dois espaços ("Adalto  - ..."): o HTML junta, como a 9815 mostra.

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
